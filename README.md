# Cafe Cantina (MVP)

Sistema de fidelidade de cafe da Cantina na URI com PWA mobile-first e fluxo operacional centrado em:

- cupom QR avulso single-use entregue no balcao
- resgate posterior pelo celular do cliente
- folha A4 com lotes imprimiveis de cupons unicos

## Stack atual (sem Python)

- Frontend: React + Vite + PWA
- Backend: Node.js + TypeScript + Express + SQLite (`better-sqlite3`)

## Estrutura

- `backend-ts/`: API principal do MVP (Node/TS)
- `frontend/`: app PWA cliente/atendente/admin
- `docs/`: arquitetura e entregaveis
- `backend/`: versao anterior (legado, nao usar)

## Rodar local (oficial)

Backend:

```bash
cd backend-ts
copy .env.example .env
npm install
npm run seed
npm run dev
```

Se o login entrar, mas o painel cair em `Not authenticated` no ambiente local HTTP, confirme `COOKIE_SECURE=false` no `backend-ts/.env`.

Para seguranca basica contra tentativa de forca bruta no login, ajuste se necessario:
`LOGIN_RATE_LIMIT_WINDOW_MS` e `LOGIN_RATE_LIMIT_MAX_ATTEMPTS`.

Validacao rapida:

```bash
cd backend-ts
npm test
```

Frontend:

```bash
cd frontend
copy .env.example .env
npm install
npm run dev
```

App web: `http://localhost:5173`  
API: `http://localhost:8001`

Se o frontend mostrar `Failed to fetch`, confira se esta chamando a API correta no arquivo `frontend/.env`:

```bash
VITE_API_URL=http://localhost:8001/api
```

Em alguns ambientes Windows com outro servico local em `localhost`, pode ser necessario usar:

```bash
VITE_API_URL=http://[::1]:8001/api
```

## Operacao do MVP

- o atendente nao pontua cafe no balcao como fluxo oficial
- a compra gera 1 cupom QR unico impresso
- o cliente entra pelo celular, pelo link da bio ou pelo proprio QR do cupom
- o ponto entra no momento do resgate

## Deploy

Guia de deploy em:

- [docs/DEPLOY.md](/C:/Users/viniNotebook/Desktop/Cantina/cafe-cantina/docs/DEPLOY.md)
- [docs/APPWRITE.md](/C:/Users/viniNotebook/Desktop/Cantina/cafe-cantina/docs/APPWRITE.md)

Resumo do modelo atual:

- frontend em `Appwrite Sites`
- backend em `Appwrite Functions`
- em producao, nao use `VITE_API_URL`; use `VITE_APPWRITE_ENDPOINT`, `VITE_APPWRITE_PROJECT_ID` e `VITE_APPWRITE_FUNCTION_ID`

## Logins seed

- Admin: `55999999901` + `1990-01-01`
- Atendente: `55999999902` + `1998-05-10`
- Cliente: `55999999903` + `2006-08-22`
