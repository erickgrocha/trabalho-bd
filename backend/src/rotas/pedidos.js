import { Router } from 'express'
import { pool } from '../db.js'

const router = Router()

// Erro de validação dos itens: interrompe a transação e vira resposta 400.
class ErroItem extends Error {}

// Descobre o produto e o preço de UM item consultando o banco.
// O preço nunca vem do front: sempre da tabela, já com o desconto aplicado.
async function precoDoItem(client, item) {
  const { rows } = await client.query(`
    SELECT  p.id,
            j.id IS NOT NULL AS eh_jogo
    FROM    produto p
    LEFT JOIN jogo j ON j.id = p.id
    WHERE   p.slug = $1
  `, [item.slug])

  if (rows.length === 0) {
    throw new ErroItem(`Produto não encontrado: ${item.slug}`)
  }
  const produto = rows[0]

  if (produto.eh_jogo) {
    if (!item.plataforma) {
      throw new ErroItem(`Escolha a plataforma de ${item.slug}`)
    }
    // Jogo: o preço depende da plataforma (atributo do relacionamento N:M).
    const plat = await client.query(`
      SELECT  jp.plataforma_id,
              ROUND(jp.preco * (1 - COALESCE(jp.desconto, 0) / 100), 2) AS valor
      FROM    jogo_plataforma jp
      JOIN    plataforma pl ON pl.id = jp.plataforma_id
      WHERE   jp.jogo_id = $1
        AND   pl.nome = $2
    `, [produto.id, item.plataforma])

    if (plat.rows.length === 0) {
      throw new ErroItem(`${item.slug} não está disponível para ${item.plataforma}`)
    }
    return { produto_id: produto.id, plataforma_id: plat.rows[0].plataforma_id, valor: plat.rows[0].valor }
  }

  // Console: preço próprio e item sem plataforma (plataforma_id NULL).
  const cons = await client.query(`
    SELECT  ROUND(preco * (1 - COALESCE(desconto, 0) / 100), 2) AS valor
    FROM    console
    WHERE   id = $1
  `, [produto.id])
  return { produto_id: produto.id, plataforma_id: null, valor: cons.rows[0].valor }
}

// POST /api/pedidos
router.post('/pedidos', async (req, res) => {
  const corpo = req.body ?? {}
  const clienteId = Number(corpo.cliente_id)
  const itens = corpo.itens

  if (!Number.isInteger(clienteId) || clienteId < 1) {
    return res.status(400).json({ erro: 'cliente_id inválido' })
  }
  const itensValidos = Array.isArray(itens) && itens.length > 0 && itens.every((i) =>
    i && typeof i.slug === 'string' && i.slug !== '' &&
    Number.isInteger(i.quantidade) && i.quantidade >= 1 &&
    (i.plataforma === undefined || i.plataforma === null || typeof i.plataforma === 'string'))
  if (!itensValidos) {
    return res.status(400).json({ erro: 'Itens do pedido inválidos' })
  }

  const cliente = await pool.query('SELECT 1 FROM cliente WHERE id = $1', [clienteId])
  if (cliente.rows.length === 0) {
    return res.status(404).json({ erro: 'Cliente não encontrado' })
  }

  // A transação precisa de UMA conexão só: BEGIN, os INSERTs e o COMMIT
  // têm que passar pelo mesmo client (o pool poderia usar conexões diferentes).
  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    // Mesmo produto na mesma plataforma vira uma linha só, somando as quantidades
    // (o UNIQUE de item_pedido não deixa gravar duas linhas iguais).
    const agrupados = new Map()
    for (const item of itens) {
      const { produto_id, plataforma_id, valor } = await precoDoItem(client, item)
      const chave = `${produto_id}-${plataforma_id}`
      const existente = agrupados.get(chave)
      if (existente) existente.quantidade += item.quantidade
      else agrupados.set(chave, { produto_id, plataforma_id, valor, quantidade: item.quantidade })
    }

    // O pagamento é simulado: não existe etapa de pagamento no sistema,
    // então o pedido já nasce 'confirmado' (o padrão da tabela seria 'pendente').
    const pedido = await client.query(`
      INSERT INTO pedido (cliente_id, status)
      VALUES ($1, 'confirmado')
      RETURNING id
    `, [clienteId])
    const pedidoId = pedido.rows[0].id

    for (const item of agrupados.values()) {
      await client.query(`
        INSERT INTO item_pedido (pedido_id, produto_id, plataforma_id, quantidade, valor_unitario)
        VALUES ($1, $2, $3, $4, $5)
      `, [pedidoId, item.produto_id, item.plataforma_id, item.quantidade, item.valor])
    }

    await client.query('COMMIT')

    // O total não é coluna: é calculado pela view a partir dos itens.
    const total = await client.query(`
      SELECT valor_total::float8 AS valor_total
      FROM   vw_pedido_total
      WHERE  pedido_id = $1
    `, [pedidoId])

    res.status(201).json({ id: pedidoId, valor_total: total.rows[0].valor_total })
  } catch (err) {
    // Qualquer erro desfaz tudo: não fica pedido sem itens nem itens pela metade.
    await client.query('ROLLBACK')
    if (err instanceof ErroItem) {
      return res.status(400).json({ erro: err.message })
    }
    throw err
  } finally {
    client.release()
  }
})

export default router
