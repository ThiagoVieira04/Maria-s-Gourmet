# Deploy (Vercel + Supabase)

A aplicação roda como **site estático (Vite) + função serverless Express** na Vercel, usando o PostgreSQL do Supabase.

## Arquitetura do deploy

- `dist/` — build do frontend React servido pela CDN da Vercel.
- `api/index.ts` — função serverless que expõe o app Express; `vercel.json` reescreve `/api/*` e `/uploads/*` para ela e aplica fallback do SPA.
- `server/db.ts` — cria o schema e o seed automaticamente na primeira conexão (cold start).

## Passo a passo

1. Supabase → **Connect → Transaction pooler** → copie a connection string (porta `6543`).
2. Vercel → projeto → **Settings → Environment Variables** (Production):
   - `DATABASE_URL` = connection string do pooler com a senha atual do banco (**tipo Secret**).
   - `ADMIN_EMAIL` = e-mail do admin.
   - `ADMIN_PASSWORD` = senha forte do admin, obrigatória (mínimo 12 caracteres, com letras e números; usada só quando não existe admin no banco).
3. Faça o deploy (push na `main` ou **Redeploy**).
4. Testes de fumaça:
   - `GET /api/health` → `{ "ok": true }`
   - `GET /api/store` → catálogo e configurações
   - `/` → loja carrega
   - `/admin` → login com `ADMIN_EMAIL` / `ADMIN_PASSWORD`
   - Criar um pedido de teste e conferir no Supabase → Table Editor → `orders`.

As variáveis `SUPABASE_URL` e `SUPABASE_ANON_KEY` não são usadas pelo código atual e podem ser removidas da Vercel.

## Banco e migrations

- O schema é criado automaticamente por `migrate()` (`server/db.ts`) na primeira conexão.
- A versão manual está em `supabase/migrations/001_init.sql`.
- Todas as tabelas têm RLS habilitado sem políticas (bloqueia o Data API público).

## Scripts

| Comando | Função |
| --- | --- |
| `npm run dev` | API local (`tsx watch`) + Vite (`5173`); exige `DATABASE_URL` no `.env` |
| `npm run build` | typecheck + build web + build servidor local |
| `npm start` | servidor Node local de produção (`dist-server/index.js`) |
| `npm test` | 28 testes com PostgreSQL em memória (`pg-mem`) |
| `npm run seed:reset` | apaga e recria dados de demonstração; só roda com banco local (bloqueado em produção e em banco remoto sem `ALLOW_DEMO_RESET=1`) |

## Rollback

- Código: na Vercel, **Deployments → Promote** de um deployment anterior.
- Banco: as tabelas não são destrutivas entre versões; para restaurar dados, use um backup do Supabase (**Database → Backups**) ou exporte antes de mudanças maiores.
