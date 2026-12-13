// Rotas de catálogo: só LEITURA (SELECT) de jogos, consoles, diretores e busca.
//
// Regras que valem para todas as consultas daqui:
// - O SQL é escrito à mão e os valores que vêm da URL entram como parâmetros
//   ($1, $2...). O driver manda o valor separado do SQL, então o texto digitado
//   pelo usuário nunca vira comando (isso evita SQL injection).
// - O driver pg devolve NUMERIC como texto ("199.90") para não perder precisão.
//   Por isso os preços e médias são convertidos no próprio SQL com ::float8,
//   e o JSON já sai com número.
// - Preço final = preco * (1 - desconto / 100). Desconto NULL significa
//   "sem promoção", então COALESCE(desconto, 0) troca o NULL por 0 na conta.
import { Router } from 'express'
import { pool } from '../db.js'

const router = Router()

// ---------------------------------------------------------------------
// JOGOS
// ---------------------------------------------------------------------

// GET /api/jogos — lista de jogos para a vitrine.
router.get('/jogos', async (req, res) => {
  // produto JOIN jogo: pega só os produtos que são jogos (especialização).
  // LEFT JOIN jogo_plataforma: um jogo aparece uma vez para cada plataforma;
  //   o GROUP BY junta essas linhas de volta em uma por jogo, e o MIN pega
  //   o menor preço final entre as plataformas ("a partir de R$ ...").
  //   É LEFT para um jogo ainda sem plataforma aparecer (com preço null).
  // A subconsulta busca a primeira imagem da mídia (menor "ordem" entre as
  //   do tipo 'imagem'; a ordem 1 costuma ser o trailer, que não serve de capa).
  const { rows } = await pool.query(`
    SELECT  p.id,
            p.nome,
            p.slug,
            ROUND(MIN(jp.preco * (1 - COALESCE(jp.desconto, 0) / 100)), 2)::float8 AS preco_final,
            (SELECT m.url
               FROM midia m
              WHERE m.jogo_id = p.id AND m.tipo = 'imagem'
              ORDER BY m.ordem
              LIMIT 1) AS imagem
    FROM    produto p
    JOIN    jogo j                 ON j.id = p.id
    LEFT JOIN jogo_plataforma jp   ON jp.jogo_id = j.id
    GROUP BY p.id, p.nome, p.slug
    ORDER BY p.nome
  `)
  res.json(rows)
})

// GET /api/jogos/:slug — página de detalhe de um jogo.
router.get('/jogos/:slug', async (req, res) => {
  // 1) Dados principais. O jogo não guarda o estúdio: o caminho é
  //    jogo -> diretor -> estudio. A distribuidora está ligada direto no jogo.
  const { rows } = await pool.query(`
    SELECT  p.id,
            p.nome,
            p.slug,
            j.descricao,
            d.nome   AS diretor,
            d.slug   AS diretor_slug,
            e.nome   AS estudio,
            di.nome  AS distribuidora
    FROM    produto p
    JOIN    jogo j           ON j.id  = p.id
    JOIN    diretor d        ON d.id  = j.diretor_id
    JOIN    estudio e        ON e.id  = d.estudio_id
    JOIN    distribuidora di ON di.id = j.distribuidora_id
    WHERE   p.slug = $1
  `, [req.params.slug])

  // Nenhuma linha: não existe jogo com esse slug.
  if (rows.length === 0) {
    return res.status(404).json({ erro: 'Jogo não encontrado' })
  }
  const jogo = rows[0]

  // As 4 consultas abaixo só dependem do id do jogo e não dependem uma da
  // outra, então rodam ao mesmo tempo (Promise.all), cada uma em uma conexão do pool.
  const [plataformas, midias, avaliacoes, resumo] = await Promise.all([
    // 2) Plataformas: preço e desconto são atributos do relacionamento N:M
    //    jogo_plataforma, por isso vêm de lá (e não do produto).
    pool.query(`
      SELECT  pl.id,
              pl.nome,
              jp.preco::float8    AS preco,
              jp.desconto::float8 AS desconto,
              ROUND(jp.preco * (1 - COALESCE(jp.desconto, 0) / 100), 2)::float8 AS preco_final
      FROM    jogo_plataforma jp
      JOIN    plataforma pl ON pl.id = jp.plataforma_id
      WHERE   jp.jogo_id = $1
      ORDER BY pl.nome
    `, [jogo.id]),

    // 3) Mídias (entidade fraca): identificadas por (jogo_id, ordem), na ordem de exibição.
    pool.query(`
      SELECT  ordem, tipo, url
      FROM    midia
      WHERE   jogo_id = $1
      ORDER BY ordem
    `, [jogo.id]),

    // 4) Avaliações com o nome de quem avaliou: o nome não fica na avaliação,
    //    vem do cadastro do cliente (JOIN cliente). Mais recentes primeiro.
    pool.query(`
      SELECT  a.id,
              a.nota,
              a.comentario,
              a.data_avaliacao,
              c.nome AS cliente
      FROM    avaliacao a
      JOIN    cliente c ON c.id = a.cliente_id
      WHERE   a.jogo_id = $1
      ORDER BY a.data_avaliacao DESC
    `, [jogo.id]),

    // 5) Média e total. Sem avaliações, AVG devolve NULL e COUNT devolve 0.
    //    COUNT é bigint, que o pg também devolve como texto: ::int resolve.
    pool.query(`
      SELECT  ROUND(AVG(nota), 1)::float8 AS media,
              COUNT(*)::int               AS total
      FROM    avaliacao
      WHERE   jogo_id = $1
    `, [jogo.id]),
  ])

  res.json({
    ...jogo,
    plataformas: plataformas.rows,
    midias: midias.rows,
    avaliacoes: avaliacoes.rows,
    media_avaliacoes: resumo.rows[0].media,
    total_avaliacoes: resumo.rows[0].total,
  })
})

// ---------------------------------------------------------------------
// CONSOLES
// ---------------------------------------------------------------------

// GET /api/consoles — lista de consoles.
router.get('/consoles', async (req, res) => {
  // produto JOIN console: só os produtos que são consoles.
  // O console tem um preço só (coluna dele), diferente do jogo.
  // JOIN plataforma: traz o nome da plataforma a que o console pertence.
  const { rows } = await pool.query(`
    SELECT  p.id,
            p.nome,
            p.slug,
            c.fabricante,
            c.tipo,
            c.geracao,
            c.imagem,
            c.preco::float8    AS preco,
            c.desconto::float8 AS desconto,
            ROUND(c.preco * (1 - COALESCE(c.desconto, 0) / 100), 2)::float8 AS preco_final,
            pl.nome AS plataforma
    FROM    produto p
    JOIN    console c     ON c.id  = p.id
    JOIN    plataforma pl ON pl.id = c.plataforma_id
    ORDER BY p.nome
  `)
  res.json(rows)
})

// GET /api/consoles/:slug — detalhe de um console.
router.get('/consoles/:slug', async (req, res) => {
  // Mesma consulta da lista, filtrando pelo slug da URL.
  const { rows } = await pool.query(`
    SELECT  p.id,
            p.nome,
            p.slug,
            c.fabricante,
            c.tipo,
            c.geracao,
            c.imagem,
            c.preco::float8    AS preco,
            c.desconto::float8 AS desconto,
            ROUND(c.preco * (1 - COALESCE(c.desconto, 0) / 100), 2)::float8 AS preco_final,
            pl.nome AS plataforma
    FROM    produto p
    JOIN    console c     ON c.id  = p.id
    JOIN    plataforma pl ON pl.id = c.plataforma_id
    WHERE   p.slug = $1
  `, [req.params.slug])

  if (rows.length === 0) {
    return res.status(404).json({ erro: 'Console não encontrado' })
  }
  res.json(rows[0])
})

// ---------------------------------------------------------------------
// DIRETORES
// ---------------------------------------------------------------------

// GET /api/diretores — lista de diretores com o estúdio de cada um.
router.get('/diretores', async (req, res) => {
  const { rows } = await pool.query(`
    SELECT  d.id,
            d.nome,
            d.slug,
            d.foto,
            e.nome AS estudio
    FROM    diretor d
    JOIN    estudio e ON e.id = d.estudio_id
    ORDER BY d.nome
  `)
  res.json(rows)
})

// GET /api/diretores/:slug — um diretor e os jogos que ele dirigiu.
router.get('/diretores/:slug', async (req, res) => {
  // 1) O diretor (mesma consulta da lista, filtrando pelo slug).
  const { rows } = await pool.query(`
    SELECT  d.id,
            d.nome,
            d.slug,
            d.foto,
            e.nome AS estudio
    FROM    diretor d
    JOIN    estudio e ON e.id = d.estudio_id
    WHERE   d.slug = $1
  `, [req.params.slug])

  if (rows.length === 0) {
    return res.status(404).json({ erro: 'Diretor não encontrado' })
  }
  const diretor = rows[0]

  // 2) Jogos do diretor: mesma consulta de GET /api/jogos (menor preço e
  //    primeira imagem), só que filtrando pela FK jogo.diretor_id.
  const jogos = await pool.query(`
    SELECT  p.id,
            p.nome,
            p.slug,
            ROUND(MIN(jp.preco * (1 - COALESCE(jp.desconto, 0) / 100)), 2)::float8 AS preco_final,
            (SELECT m.url
               FROM midia m
              WHERE m.jogo_id = p.id AND m.tipo = 'imagem'
              ORDER BY m.ordem
              LIMIT 1) AS imagem
    FROM    produto p
    JOIN    jogo j                 ON j.id = p.id
    LEFT JOIN jogo_plataforma jp   ON jp.jogo_id = j.id
    WHERE   j.diretor_id = $1
    GROUP BY p.id, p.nome, p.slug
    ORDER BY p.nome
  `, [diretor.id])

  res.json({ ...diretor, jogos: jogos.rows })
})

// ---------------------------------------------------------------------
// BUSCA
// ---------------------------------------------------------------------

// GET /api/busca?q=texto — produtos (jogos e consoles) cujo nome contém o texto.
router.get('/busca', async (req, res) => {
  const texto = String(req.query.q ?? '').trim()

  // Busca vazia: não vai ao banco, devolve lista vazia.
  if (texto === '') {
    return res.json([])
  }

  // No LIKE/ILIKE, % e _ são curingas. Colocamos uma \ antes deles (e da
  // própria \) para que, se o usuário digitar "%", ele seja procurado como texto.
  const escapado = texto.replace(/[\\%_]/g, '\\$&')

  // ILIKE = LIKE sem diferenciar maiúsculas de minúsculas.
  // '%' antes e depois = "contém o texto em qualquer posição".
  // LEFT JOIN jogo / console: o produto é sempre um dos dois (especialização);
  //   o CASE olha qual dos dois JOINs encontrou a linha para dizer o tipo.
  const { rows } = await pool.query(`
    SELECT  p.id,
            p.nome,
            p.slug,
            CASE
              WHEN j.id IS NOT NULL THEN 'jogo'
              WHEN c.id IS NOT NULL THEN 'console'
            END AS tipo
    FROM    produto p
    LEFT JOIN jogo j    ON j.id = p.id
    LEFT JOIN console c ON c.id = p.id
    WHERE   p.nome ILIKE $1
    ORDER BY p.nome
  `, ['%' + escapado + '%'])

  res.json(rows)
})

export default router
