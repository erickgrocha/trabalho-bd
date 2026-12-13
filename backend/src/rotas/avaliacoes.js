import { Router } from 'express'
import { pool } from '../db.js'

const router = Router()

// POST /api/jogos/:slug/avaliacoes
router.post('/jogos/:slug/avaliacoes', async (req, res) => {
  const corpo = req.body ?? {}
  const clienteId = Number(corpo.cliente_id)
  const nota = corpo.nota
  const comentario = typeof corpo.comentario === 'string' ? corpo.comentario.trim() : ''

  if (!Number.isInteger(clienteId) || clienteId < 1) {
    return res.status(400).json({ erro: 'cliente_id inválido' })
  }
  if (!Number.isInteger(nota) || nota < 1 || nota > 5) {
    return res.status(400).json({ erro: 'A nota deve ser de 1 a 5' })
  }
  if (comentario === '') {
    return res.status(400).json({ erro: 'Escreva um comentário' })
  }

  const jogo = await pool.query(`
    SELECT  j.id
    FROM    produto p
    JOIN    jogo j ON j.id = p.id
    WHERE   p.slug = $1
  `, [req.params.slug])
  if (jogo.rows.length === 0) {
    return res.status(404).json({ erro: 'Jogo não encontrado' })
  }
  const jogoId = jogo.rows[0].id

  // Só quem comprou pode avaliar. EXISTS para na primeira linha encontrada:
  // basta UM item desse jogo num pedido confirmado ou entregue do cliente.
  // Pedido pendente ou cancelado não conta.
  const compra = await pool.query(`
    SELECT EXISTS (
      SELECT 1
      FROM   pedido pe
      JOIN   item_pedido i ON i.pedido_id = pe.id
      WHERE  pe.cliente_id = $1
        AND  i.produto_id  = $2
        AND  pe.status IN ('confirmado', 'entregue')
    ) AS comprou
  `, [clienteId, jogoId])
  if (!compra.rows[0].comprou) {
    return res.status(403).json({ erro: 'Você precisa comprar este jogo para avaliá-lo' })
  }

  try {
    // O CTE (WITH) faz o INSERT e, na mesma consulta, junta com cliente
    // para devolver o nome de quem avaliou.
    const { rows } = await pool.query(`
      WITH nova AS (
        INSERT INTO avaliacao (nota, comentario, cliente_id, jogo_id)
        VALUES ($1, $2, $3, $4)
        RETURNING id, nota, comentario, data_avaliacao, cliente_id
      )
      SELECT  nova.id,
              nova.nota,
              nova.comentario,
              nova.data_avaliacao,
              c.nome AS cliente
      FROM    nova
      JOIN    cliente c ON c.id = nova.cliente_id
    `, [nota, comentario, clienteId, jogoId])
    res.status(201).json(rows[0])
  } catch (err) {
    // UNIQUE (cliente_id, jogo_id): uma avaliação por cliente em cada jogo.
    if (err.code === '23505') {
      return res.status(409).json({ erro: 'Você já avaliou este jogo' })
    }
    throw err
  }
})

export default router
