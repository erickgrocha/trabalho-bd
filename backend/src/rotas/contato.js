import { Router } from 'express'
import { pool } from '../db.js'

const router = Router()

// POST /api/contato — mensagem do formulário "Fale conosco".
// data_envio e status ('pendente') ficam com o DEFAULT da tabela.
router.post('/contato', async (req, res) => {
  const corpo = req.body ?? {}
  const nome = typeof corpo.nome === 'string' ? corpo.nome.trim() : ''
  const comentario = typeof corpo.comentario === 'string' ? corpo.comentario.trim() : ''

  if (nome === '' || nome.length > 120) {
    return res.status(400).json({ erro: 'Informe o nome' })
  }
  if (comentario === '') {
    return res.status(400).json({ erro: 'Escreva a mensagem' })
  }

  const { rows } = await pool.query(`
    INSERT INTO contato (nome, comentario)
    VALUES ($1, $2)
    RETURNING id, nome, comentario, data_envio, status
  `, [nome, comentario])
  res.status(201).json(rows[0])
})

export default router
