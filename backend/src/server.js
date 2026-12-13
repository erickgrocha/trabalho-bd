// Ponto de entrada do backend: cria o servidor Express e liga as rotas.
import express from 'express'
import { pool } from './db.js'
import catalogo from './rotas/catalogo.js'
import clientes from './rotas/clientes.js'
import pedidos from './rotas/pedidos.js'
import avaliacoes from './rotas/avaliacoes.js'
import contato from './rotas/contato.js'

const app = express()

// Converte o corpo das requisições em JSON (vai ser usado no cadastro e nos pedidos).
app.use(express.json())

// Rota de saúde: confirma que o servidor está no ar E que o banco responde.
// SELECT NOW() não lê nenhuma tabela, só pede a hora atual ao PostgreSQL.
app.get('/api/saude', async (req, res) => {
  const { rows } = await pool.query('SELECT NOW() AS agora')
  res.json({ ok: true, banco: rows[0].agora })
})

// Rotas de catálogo (jogos, consoles, diretores e busca), todas sob /api.
app.use('/api', catalogo)
app.use('/api', clientes)
app.use('/api', pedidos)
app.use('/api', avaliacoes)
app.use('/api', contato)

// Middleware de erro: tem 4 parâmetros, por isso o Express sabe que é de erro.
// No Express 5, um erro lançado dentro de uma rota async (ex.: SQL inválido,
// banco fora do ar) chega aqui sozinho, sem precisar de try/catch em cada rota.
app.use((err, req, res, next) => {
  // Corpo com JSON malformado: o erro é de quem enviou, não do servidor.
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ erro: 'JSON inválido' })
  }
  console.error(err)
  res.status(500).json({ erro: 'Erro interno no servidor' })
})

const porta = Number(process.env.PORT) || 3000
app.listen(porta, () => {
  console.log(`Backend rodando em http://localhost:${porta}`)
})
