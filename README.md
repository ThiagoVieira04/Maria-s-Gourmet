# Maria's Gourmet — Quentinhas caseiras em Piabetá, Magé/RJ

Webapp completo de pedidos online para a **Maria's Gourmet**: loja mobile-first (PWA), checkout com entrega ou retirada, pagamento via **PIX manual**, dinheiro ou cartão na entrega/retirada, acompanhamento do pedido por link e painel administrativo completo.

> **Slogan:** “Faça seu pedido pelo nosso link e receba no conforto do seu lar.”
>
> **Regra do cardápio:** quentinhas de **tamanho único por R$ 12,00**, cada sabor é um produto próprio e **toda quentinha acompanha salada à parte grátis**. A salada entra na comanda e no histórico do pedido como `Salada à parte (incluída)` com valor `R$ 0,00`.

---

## 1. Como rodar

Pré-requisitos: **Node.js 22 ou superior**, npm e um banco **PostgreSQL (Supabase)**.

```powershell
Copy-Item .env.example .env
# edite .env e preencha DATABASE_URL com a connection string do Supabase
npm install
npm run dev
```

- Loja: http://localhost:5173
- Painel: http://localhost:5173/admin
- API (Express): http://localhost:3001 (o Vite faz proxy de `/api` e `/uploads`)

O schema é criado automaticamente na primeira conexão (`server/db.ts`) e os dados de exemplo são inseridos se o banco estiver vazio. A versão manual da migration está em `supabase/migrations/001_init.sql`.

Para rodar como em produção (um único serviço Node servindo API + site + uploads):

```powershell
npm run build
npm start
```

- Loja: http://localhost:3001
- Painel: http://localhost:3001/admin

### Credenciais locais do painel

Criadas no primeiro start a partir do arquivo `.env` (que não vai para o repositório):

| Campo | Valor local |
| --- | --- |
| Usuário | `marias` |
| Senha | `mariasadmin` |

O login do painel aceita usuário ou e-mail. Altere usuário e senha em **Painel → Configurações → Usuário e senha de acesso ao painel**. Ao trocar, os outros dispositivos conectados são desconectados automaticamente. Para outro ambiente, copie `.env.example` para `.env` e defina `ADMIN_USERNAME` / `ADMIN_PASSWORD` antes do primeiro start.

### Scripts

| Comando | O que faz |
| --- | --- |
| `npm run dev` | API (tsx watch) + Vite em paralelo, com proxy para a API |
| `npm run build` | `typecheck` + build do frontend (Vite) + bundle do servidor (tsup) |
| `npm start` | Sobe o servidor de produção (`dist-server/index.js`) servindo `dist/` |
| `npm run typecheck` | TypeScript do frontend, servidor e configs |
| `npm run lint` | ESLint em todo o projeto |
| `npm test` | Testes de API, PIX e horários (Vitest) |
| `npm run seed:reset` | **Apaga** banco e recria cardápio/configurações de exemplo |
| `npm run assets` | Opcional: rebaixa as fotos ilustrativas e recria ícones/logo em `public/` (Unsplash + sharp) |

---

## 2. O que está pronto

### Loja (cliente)

- Home com apresentação, destaques, “como funciona” e rodapé com horários.
- Cardápio com busca, filtro por categoria, destaques, preço promocional e selo de salada inclusa.
- Modal do produto com quantidade, observação livre (atalhos como “Sem salada”, “Sem cebola”), grupos de adicionais e opções.
- Sacola lateral (drawer) com validação de loja aberta e pedido mínimo de entrega.
- Checkout:
  - Entrega ou retirada (conforme configuração da loja).
  - **CEP com preenchimento automático via ViaCEP** (rua, bairro, cidade, UF), número, complemento e referência.
  - Taxa de entrega por bairro/região cadastrada no painel.
  - Pagamentos: **PIX**, **dinheiro** (com campo de troco) e **cartão** (débito/crédito, apenas na entrega/retirada — sem cartão online).
  - Resumo, observações do pedido, validação em tempo real e máscaras de telefone/CEP/moeda.
- Acompanhamento do pedido por link público (`/pedido/:token`) com linha do tempo, itens, endereço, histórico e atualização automática:
  - Tela do PIX com QR Code, copia-e-cola e dados do recebedor (Shirley Souza de Aguiar Cordeiro, CPF `015.777.497.07`, Mercado Pago, Piabetá, Magé/RJ).
  - Botão **“Já fiz o pagamento”** — apenas avisa a loja; a confirmação depende da conferência manual no app do banco.
  - Para dinheiro/cartão, o pedido já entra como recebido, com pagamento “a receber”.
- PWA: manifest, ícones, service worker (network-first para navegação; nunca cacheia `/api` nem `/uploads`), fontes locais (Fraunces + Manrope) e imagem Open Graph.

### Painel administrativo (`/admin`)

- Login por usuário ou e-mail com sessão em cookie `HttpOnly`/`SameSite=Lax`, token opaco salvo como hash no banco, senha com `scrypt` e rate limit no login.
- **Resumo**: status da loja (automático, forçar aberto ou fechado), indicadores do dia, pedidos recentes, mais pedidos e ticket médio.
- **Pedidos**: filtros (PIX em conferência, aguardando PIX, em andamento, finalizados, cancelados), busca por código/nome/telefone, atualização automática, tabela no desktop e cards no mobile.
  - Detalhe do pedido com **confirmar pagamento PIX** ou **“não localizei o pagamento”** (volta para “aguardando pagamento”).
  - Fluxo: pedido recebido → em preparo → saiu para entrega / pronto para retirada → entregue / retirado.
  - Confirmação de recebimento em dinheiro/cartão; cancelamento com motivo visível ao cliente; contato por WhatsApp/telefone; **impressão de comanda 80 mm** com itens, adicionais inclusos (salada R$ 0,00), troco e endereço.
- **Cardápio**: CRUD de categorias e produtos, foto por upload (JPG/PNG/WebP até 5 MB), URL ou banco de imagens de exemplo, preço promocional, itens inclusos, destaque, disponibilidade, exibição, busca/filtros e atalhos de ativar/desativar.
- **Entrega**: ativar/desativar entrega e retirada, pedido mínimo, endereço e instruções de retirada, CRUD de bairros/regiões com taxa, tempo estimado e ordem.
- **Configurações**: dados da loja (nome, Instagram, slogan, descrição, WhatsApp, endereço/cidade/UF), horários por dia da semana com status manual, formas de pagamento e conta PIX, aviso de dados de exemplo e troca de senha.
- Aviso de **dados de exemplo** no topo do painel enquanto `demoData` estiver ativo.

---

## 3. Arquitetura

Aplicação **autossuficiente**: o único serviço externo obrigatório é o PostgreSQL do Supabase.

| Camada | Tecnologia |
| --- | --- |
| Frontend | React 19, Vite 8, TypeScript 6, Tailwind CSS v4, React Router 7, TanStack Query, React Hook Form + Zod, Radix Dialog, sonner, lucide-react |
| Backend | Node.js 22 + Express 5, `pg` (PostgreSQL/Supabase), Zod, multer, qrcode, cookie-parser |
| Dados | PostgreSQL no Supabase via `DATABASE_URL`; imagens enviadas pelo painel ficam na tabela `uploads` (base64) e são servidas em `/uploads/:arquivo` |
| Build | Vite (frontend) + tsup (servidor local) + função serverless `api/index.ts` (Vercel) |
| Testes | Vitest com PostgreSQL em memória (`pg-mem`), `fetch` contra o app Express |

```text
├─ src/                 # frontend React
│  ├─ pages/            # Home, Menu, Checkout, Order, NotFound
│  ├─ admin/            # painel (login, gate, resumo, pedidos, cardápio, entrega, configurações)
│  ├─ components/       # header, footer, sacola, cards, modal de produto, UI base
│  └─ lib/              # API client, carrinho, formatação, store query
├─ shared/types.ts      # contratos compartilhados entre frontend e servidor
├─ server/              # API Express, banco, seed, PIX, pedidos, validação, testes
│  └─ scripts/reset-demo.ts
├─ public/              # imagens, marca, ícones, manifest, service worker, OG image
├─ scripts/prepare-assets.mjs
├─ data/                # banco SQLite + uploads (ignorado pelo git)
├─ dist/                # build do frontend
└─ dist-server/         # bundle do servidor
```

### Variáveis de ambiente

| Variável | Padrão | Descrição |
| --- | --- | --- |
| `DATABASE_URL` | — (obrigatória) | Connection string do PostgreSQL (na Vercel, use o Transaction pooler do Supabase, porta `6543`). |
| `PORT` | `3001` | Porta do servidor local |
| `DIST_DIR` | `./dist` | Pasta do build do frontend |
| `ADMIN_NAME` | `Maria's Gourmet` | Nome exibido do administrador |
| `ADMIN_USERNAME` | `marias` | Usuário (ou e-mail) do admin criado no seed (`ADMIN_EMAIL` ainda é aceito por compatibilidade) |
| `ADMIN_PASSWORD` | — (obrigatória no primeiro start) | Senha do admin criado no seed (mínimo 8 caracteres) |

O admin do seed só é criado quando ainda não existe nenhum usuário. `npm run seed:reset` recria tudo do zero (cardápio, bairros, configurações, uploads e admin).

Detalhes de Supabase (modelo, RLS, uploads) em [`docs/SUPABASE.md`](docs/SUPABASE.md) e de deploy em [`docs/DEPLOY.md`](docs/DEPLOY.md).

---

## 4. PIX manual (agora) e automático (depois)

- O servidor gera um **BR Code EMV** próprio com valor exato, `txid` do pedido (ex.: `MG0001`) e cidade `MAGE`, e converte em QR Code (pacote `qrcode`).
- O snapshot do pedido guarda o payload PIX e os dados do recebedor no momento da compra.
- O cliente só consegue **sinalizar** que pagou (`payment_review`); somente o admin marca como pago (`received`) ou rejeita (`awaiting_payment`). Nada é confirmado automaticamente.
- Pedidos em dinheiro/cartão entram como `received` com pagamento pendente e passam a `paid` quando o admin confirma ou quando o pedido é concluído.

**Para migrar para PIX automático** (quando houver credenciais do Mercado Pago): criar um webhook/rota de conciliação que consulte o pagamento pelo `txid`/referência externa e chame a mesma transição usada por `POST /api/admin/orders/:id/payment` (`confirm`) — mantendo a confirmação manual como contingência. O restante da UI e do modelo de dados já está preparado (`payment_review`, `received`, histórico e status).

---

## 5. Dados de exemplo × dados reais

O seed traz **dados de amostra** para o site já funcionar. Tudo é editável no painel (o aviso amarelo no topo do painel só some quando você desligar “Exibir aviso de dados de exemplo” em Configurações):

| Item | Situação atual | Onde ajustar |
| --- | --- | --- |
| Cardápio, descrições e preços | 15 produtos de exemplo (5 quentinhas a R$ 12,00) | Painel → Cardápio |
| Fotos dos produtos | Imagens ilustrativas do Unsplash baixadas em `public/images` | Painel → Cardápio → editar produto → enviar foto real |
| WhatsApp, Instagram e endereço completo | Exemplos/placeholder | Painel → Configurações → Dados da loja |
| Horários de funcionamento | Exemplo (seg fechado; dom 11:00–21:30; ter–sáb 11:00–22:30) | Painel → Configurações → Horários |
| Bairros, taxas e tempos | 6 regiões de exemplo (R$ 5 a R$ 10) | Painel → Entrega |
| Endereço e instruções de retirada | Exemplo | Painel → Entrega |
| Pedido mínimo | `0,00` | Painel → Entrega |
| PIX | Chave CPF `015.777.497.07`, recebedora Shirley Souza de Aguiar Cordeiro, cidade `MAGE` | Painel → Configurações → Pagamentos e PIX |

> Confira a chave PIX e faça um teste com valor baixo antes de divulgar o link. A logo usada foi a enviada em `assets/logo_Maria's.jpeg`.

---

## 6. Deploy

O app usa **Vercel (frontend estático + função serverless Express) + Supabase (PostgreSQL)**:

1. `vercel.json` define `npm run build:web`, saída `dist`, rewrites de `/api/*` e `/uploads/*` para `api/index.ts` e fallback do SPA.
2. Cadastre na Vercel (Production) as variáveis `DATABASE_URL` (Transaction pooler do Supabase, tipo Secret), `ADMIN_USERNAME` e `ADMIN_PASSWORD`.
3. Faça o deploy (push na `main` ou Redeploy). O schema e o seed são criados automaticamente na primeira requisição.
4. A função Express emite CSP, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy` e `Permissions-Policy`. A CSP libera apenas `viacep.com.br` em `connect-src`.

Backup: use os backups do Supabase ou exporte as tabelas (`orders`, `order_items`, `products`, etc.). O guia completo está em [`docs/DEPLOY.md`](docs/DEPLOY.md).

---

## 7. Qualidade e testes

- `npm run lint` — sem erros nem warnings.
- `npm run typecheck` — frontend, servidor e configs.
- `npm test` — **28 testes** em PostgreSQL em memória (`pg-mem`) cobrindo catálogo público, preço travado no servidor, salada inclusa no snapshot, criação de pedido PIX/dinheiro/cartão, BR Code, sinalização de pagamento, confirmação/rejeição de PIX, fluxo de status, autenticação/sessão/troca de senha, CRUDs, horários (fuso de Brasília e virada de meia-noite) e cabeçalhos de segurança.
- QA automatizado com Playwright (Edge headless) contra o build de produção, em mobile e desktop: fluxo PIX completo (cliente → admin confirma → entregue), fluxo dinheiro + retirada com troco, ViaCEP, CRUD de bairro, status manual, validação de senha, 404, logout e responsividade do painel.

---

## 8. Pontos de atenção e próximos passos

- **PIX automático** depende de credenciais do Mercado Pago (fora do escopo atual).
- **Notificações** (WhatsApp/e-mail) ainda não são enviadas; os botões de contato do painel abrem o WhatsApp com mensagem pronta. Um próximo passo é integrar a API oficial do WhatsApp ou e-mail transacional.
- **Dados reais do negócio** (endereço, horários, taxas, fotos) precisam ser confirmados no painel — ver seção 5.
- Antes de divulgar o link, crie um pedido de teste e confira o registro na tabela `orders` do Supabase.
