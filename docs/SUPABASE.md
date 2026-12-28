# Supabase

O backend usa o **PostgreSQL do Supabase** como único banco de dados. Não há uso do SDK/Data API no navegador: todo acesso passa pelo servidor Express (Node local ou função serverless da Vercel).

## Variáveis

| Variável | Onde usar | Descrição |
| --- | --- | --- |
| `DATABASE_URL` | Vercel (Production) e `.env` local | Connection string do PostgreSQL. Na Vercel use o **Transaction pooler** (porta `6543`). |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Vercel e `.env` | Credenciais do administrador criado no primeiro start (quando não existe nenhum admin). `ADMIN_PASSWORD` é obrigatória (mínimo 12 caracteres, com letras e números); não há senha padrão. Depois do primeiro start, a troca é feita pelo painel. |

`SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` **não são necessárias** com a arquitetura atual. O servidor conecta direto no Postgres com `DATABASE_URL` (mantida como variável secreta).

## Modelo de dados

Tabelas criadas por `server/db.ts` (e disponíveis em `supabase/migrations/001_init.sql`):

- `admin_users`, `sessions` — autenticação do painel (senha com `scrypt`, sessão opaca com hash SHA-256).
- `settings` — configurações da loja, horários, PIX e entrega em JSON.
- `categories`, `products`, `option_groups`, `options` — cardápio.
- `delivery_zones` — bairros/regiões e taxas.
- `orders`, `order_items`, `order_status_history` — pedidos com snapshot de preços/endereço e histórico.
- `uploads` - imagens enviadas pelo painel guardadas como base64 no banco e servidas em `/uploads/:arquivo` (funciona em ambiente serverless sem disco persistente).
- `rate_limits` - contadores do rate limit compartilhados entre instâncias/cold starts (login, pedidos e leituras públicas).

Todas as tabelas ficam no schema `public` com **RLS habilitado e sem políticas**: isso bloqueia leitura/escrita pelo Data API (chaves `anon`/`publishable`), enquanto o servidor acessa via `DATABASE_URL` (usuário `postgres`, que ignora RLS).

## Migrations

- Na primeira conexão (cold start local ou Vercel), `migrate()` executa `CREATE TABLE IF NOT EXISTS` e habilita RLS nas tabelas.
- Para aplicar manualmente, copie `supabase/migrations/001_init.sql` em **Supabase → SQL Editor**.
- `npm run seed:reset` recria as tabelas e insere os dados de exemplo. **Não use em produção com dados reais.**

## Segurança

- Nunca versione `DATABASE_URL` nem a senha do banco.
- Se a senha for exposta, rotacione em **Supabase → Database → Reset database password** e atualize a variável na Vercel.
- O certificado do pooler é aceito com `rejectUnauthorized: false` apenas para hosts remotos; conexões locais (`localhost`) vão sem SSL.
