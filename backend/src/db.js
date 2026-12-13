// Conexão com o PostgreSQL usando só o driver "pg" (sem ORM).
//
// O Pool mantém algumas conexões abertas e reaproveita entre as requisições,
// em vez de abrir e fechar uma conexão a cada consulta (o que é lento).
// Os dados de acesso vêm das variáveis de ambiente, lidas do backend/.env
// pela opção --env-file do Node (veja o script "dev" no package.json).
import pg from 'pg'

export const pool = new pg.Pool({
  host: process.env.PGHOST,
  port: Number(process.env.PGPORT) || 5432,
  database: process.env.PGDATABASE,
  user: process.env.PGUSER,
  password: process.env.PGPASSWORD,
})
