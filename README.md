# Mayk Games — banco de dados e API

Loja de games com catálogo de jogos, consoles e ofertas por plataforma. A interface em React + TypeScript veio do projeto que fizemos em grupo no desafio da Visão Jr.; aqui ela é a base para a parte de banco de dados: modelagem relacional, scripts SQL e uma API própria para substituir os dados que hoje estão fixos no front.

## Estrutura

- `database/` — schema, dados de exemplo e o gerador do seed
- `backend/` — API em Node.js + Express usando PostgreSQL direto (driver `pg`, sem ORM)
- `src/` e `public/` — front-end em React, TypeScript e Vite

## Modelo de dados

O script principal é `database/schema.sql` (PostgreSQL 15+). Os pontos que valem destaque:

- `produto` é a tabela pai de `jogo` e `console`: o filho usa o mesmo `id` como PK e FK. O que é comum fica no pai; cada filho guarda só os próprios campos.
- `jogo_plataforma` resolve o N:N entre jogo e plataforma. Preço e desconto ficam nessa tabela porque dependem do par (jogo, plataforma), não do jogo sozinho.
- `midia` é uma entidade fraca de `jogo`, identificada por `(jogo_id, ordem)`.
- `pedido` e `item_pedido` registram a compra. `item_pedido.valor_unitario` guarda o preço do momento da compra, então mudanças futuras de preço não alteram pedidos antigos.
- `avaliacao` tem `UNIQUE (cliente_id, jogo_id)`: um cliente avalia cada jogo uma vez. A regra "só quem comprou pode avaliar" é verificada na API.
- `vw_pedido_total` calcula o total do pedido a partir dos itens; não existe coluna repetindo esse valor.
- `cliente.senha_hash` guarda `salt:hash` gerado com scrypt. A senha em texto nunca vai para o banco.
- `item_pedido` usa `UNIQUE NULLS NOT DISTINCT` para impedir o mesmo produto/plataforma duas vezes no mesmo pedido, inclusive quando `plataforma_id` é NULL (caso dos consoles).

Também há `CHECK` nas faixas de nota, desconto e quantidade, e índices nas FKs mais consultadas.

## Como rodar

### 1. Banco

```bash
createdb maky_games
psql -d maky_games -f database/schema.sql
psql -d maky_games -f database/seed.sql
```

O `schema.sql` derruba e recria as tabelas, então não rode em um banco com dados que você queira manter. O `seed.sql` popula plataformas, estúdios, diretores, jogos, consoles, clientes e alguns pedidos de exemplo.

Se quiser regerar o seed a partir dos dados do front (Node 22+):

```bash
node --experimental-strip-types database/scripts/gerar-seed.mjs src/data database/seed.sql
```

### 2. Backend

```bash
cd backend
copy .env.example .env
npm install
npm run dev
```

No `.env`, ajuste usuário e senha do PostgreSQL. O servidor sobe em `http://localhost:3000` e a rota `GET /api/saude` confirma a conexão com o banco.

### 3. Front-end

Na raiz:

```bash
npm install
npm run dev
```

O Vite está configurado para repassar `/api` para o backend na porta 3000.

## API

| Método | Rota | O que faz |
|---|---|---|
| GET | `/api/saude` | Confirma que o servidor e o banco respondem |
| GET | `/api/jogos` | Lista os jogos com menor preço e imagem de capa |
| GET | `/api/jogos/:slug` | Detalhe do jogo: plataformas, mídias, avaliações e média |
| GET | `/api/consoles` | Lista os consoles |
| GET | `/api/consoles/:slug` | Detalhe do console |
| GET | `/api/diretores` | Lista os diretores e seus estúdios |
| GET | `/api/diretores/:slug` | Diretor e os jogos que dirigiu |
| GET | `/api/busca?q=texto` | Busca jogos e consoles pelo nome |
| POST | `/api/clientes` | Cadastro de cliente |
| POST | `/api/login` | Login por e-mail e senha |
| GET | `/api/clientes/:id/pedidos` | Histórico de pedidos do cliente |
| POST | `/api/pedidos` | Cria um pedido com itens |
| POST | `/api/jogos/:slug/avaliacoes` | Avalia um jogo (só quem comprou) |
| POST | `/api/contato` | Mensagem do formulário de contato |

Exemplo de pedido:

```json
{
  "cliente_id": 1,
  "itens": [
    { "slug": "elden-ring", "plataforma": "PC", "quantidade": 1 },
    { "slug": "playstation-5", "quantidade": 1 }
  ]
}
```

O preço é sempre buscado no banco, nunca vem do front. A criação do pedido roda em transação: ou grava o pedido e todos os itens, ou não grava nada.

## Estado atual

Cadastro, login, contato e histórico de pedidos já usam a API. As páginas de catálogo (home, listagens, detalhes e carrinho) ainda leem os dados estáticos de `src/data`; o próximo passo é trocar essas consultas pelos endpoints de jogos, consoles e diretores.

O pagamento é simulado: o pedido já nasce com status `confirmado`. A autenticação também é simples — o login devolve o cliente e a sessão fica no front, sem token.

## Créditos

A interface foi desenvolvida em grupo para o desafio da Visão Jr. (repositório original: https://github.com/rTanure/desafio-visaojr), com [@rTanure](https://github.com/rTanure), [@Arthurffv](https://github.com/Arthurffv), [@DiasCode1](https://github.com/DiasCode1) e [@erickgrocha](https://github.com/erickgrocha). A modelagem do banco, os scripts SQL e o backend são a parte desenvolvida neste repositório.
