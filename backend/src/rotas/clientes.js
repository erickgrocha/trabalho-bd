import { Router } from 'express'
import { pool } from '../db.js'
import { gerarHash, conferirSenha } from '../senha.js'

const router = Router()

const texto = (valor) => (typeof valor === 'string' ? valor.trim() : '')

// Os dois últimos dígitos do CPF são calculados a partir dos anteriores.
function cpfValido(cpf) {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false

  const digito = (qtd) => {
    let soma = 0
    for (let i = 0; i < qtd; i++) soma += Number(cpf[i]) * (qtd + 1 - i)
    const resto = (soma * 10) % 11
    return resto === 10 ? 0 : resto
  }
  return digito(9) === Number(cpf[9]) && digito(10) === Number(cpf[10])
}

// POST /api/clientes — cadastro
router.post('/clientes', async (req, res) => {
  const corpo = req.body ?? {}
  const nome = texto(corpo.nome)
  const email = texto(corpo.email).toLowerCase()
  const cpfDigitado = texto(corpo.cpf)
  const senha = typeof corpo.senha === 'string' ? corpo.senha : ''

  if (nome === '' || nome.length > 120) {
    return res.status(400).json({ erro: 'Informe o nome' })
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
    return res.status(400).json({ erro: 'E-mail inválido' })
  }
  // Aceita "123.456.789-09" ou "12345678909"; grava só os números.
  if (!/^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$/.test(cpfDigitado)) {
    return res.status(400).json({ erro: 'CPF inválido' })
  }
  const cpf = cpfDigitado.replace(/\D/g, '')
  if (!cpfValido(cpf)) {
    return res.status(400).json({ erro: 'CPF inválido' })
  }
  if (senha.length < 8) {
    return res.status(400).json({ erro: 'A senha precisa ter no mínimo 8 caracteres' })
  }

  const senhaHash = await gerarHash(senha)

  try {
    const { rows } = await pool.query(`
      INSERT INTO cliente (nome, email, cpf, senha_hash)
      VALUES ($1, $2, $3, $4)
      RETURNING id, nome, email
    `, [nome, email, cpf, senhaHash])
    res.status(201).json(rows[0])
  } catch (err) {
    // 23505 = violação de UNIQUE. O nome da constraint diz qual campo repetiu.
    if (err.code === '23505') {
      const campo = err.constraint === 'ux_cliente_email' ? 'e-mail' : 'CPF'
      return res.status(409).json({ erro: `Já existe uma conta com este ${campo}` })
    }
    throw err
  }
})

// POST /api/login
router.post('/login', async (req, res) => {
  const corpo = req.body ?? {}
  const email = texto(corpo.email)
  const senha = typeof corpo.senha === 'string' ? corpo.senha : ''

  const { rows } = await pool.query(`
    SELECT id, nome, email, senha_hash
    FROM   cliente
    WHERE  LOWER(email) = LOWER($1)
  `, [email])

  const cliente = rows[0]
  // Mesma mensagem para e-mail inexistente e senha errada: assim a tela
  // não revela quais e-mails têm conta.
  if (!cliente || !(await conferirSenha(senha, cliente.senha_hash))) {
    return res.status(401).json({ erro: 'E-mail ou senha incorretos' })
  }

  res.json({ id: cliente.id, nome: cliente.nome, email: cliente.email })
})

// GET /api/clientes/:id/pedidos — histórico de pedidos com os itens
router.get('/clientes/:id/pedidos', async (req, res) => {
  const clienteId = Number(req.params.id)
  if (!Number.isInteger(clienteId) || clienteId < 1) {
    return res.status(400).json({ erro: 'id inválido' })
  }

  const cliente = await pool.query('SELECT 1 FROM cliente WHERE id = $1', [clienteId])
  if (cliente.rows.length === 0) {
    return res.status(404).json({ erro: 'Cliente não encontrado' })
  }

  const pedidos = await pool.query(`
    SELECT  pedido_id AS id,
            data_pedido,
            status,
            valor_total::float8 AS valor_total
    FROM    vw_pedido_total
    WHERE   cliente_id = $1
    ORDER BY data_pedido DESC, pedido_id DESC
  `, [clienteId])

  // Itens de TODOS os pedidos numa consulta só: ANY($1) recebe a lista de ids.
  // LEFT JOIN plataforma porque item de console não tem plataforma.
  const ids = pedidos.rows.map((p) => p.id)
  const itens = await pool.query(`
    SELECT  i.pedido_id,
            pr.nome AS produto,
            pl.nome AS plataforma,
            i.quantidade,
            i.valor_unitario::float8 AS valor_unitario
    FROM    item_pedido i
    JOIN    produto pr      ON pr.id = i.produto_id
    LEFT JOIN plataforma pl ON pl.id = i.plataforma_id
    WHERE   i.pedido_id = ANY($1::int[])
    ORDER BY i.id
  `, [ids])

  const resposta = pedidos.rows.map((pedido) => ({
    ...pedido,
    itens: itens.rows
      .filter((item) => item.pedido_id === pedido.id)
      .map(({ pedido_id, ...item }) => item),
  }))
  res.json(resposta)
})

export default router
