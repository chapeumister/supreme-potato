# Deploy

Documentacao especifica do Appwrite:

- [docs/APPWRITE.md](/C:/Users/viniNotebook/Desktop/Cantina/cafe-cantina/docs/APPWRITE.md)

## Modelo em producao

O fluxo atual e recomendado deste projeto e:

- frontend publicado em `Appwrite Sites`
- backend publicado em `Appwrite Functions`
- frontend chamando a API pela rota de `executions` da Function
- SQLite persistido no ambiente da Function/Site oficial escolhido para a API

Hoje o backend oficial esta funcional em `cantinaapifn` e o frontend oficial esta em `cantinafrontend`.

## Backend oficial no Appwrite

O backend desta base ja esta preparado para Appwrite em:

- [backend-ts/src/appwrite-function.ts](/C:/Users/viniNotebook/Desktop/Cantina/cafe-cantina/backend-ts/src/appwrite-function.ts)
- [backend-ts/src/bootstrap.ts](/C:/Users/viniNotebook/Desktop/Cantina/cafe-cantina/backend-ts/src/bootstrap.ts)

Configuracao esperada da Function:

```bash
Runtime: node-22
Entrypoint: dist/appwrite-function.js
Build command: npm ci --include=dev && npm run build
```

Variaveis minimas:

```bash
NODE_ENV=production
JWT_SECRET=defina-um-segredo-forte
COOKIE_SECURE=true
CORS_ORIGIN=https://SEU-SITE-PUBLICADO
DB_PATH=/mnt/data/cafe_cantina.sqlite
```

Notas:

- `DB_PATH` precisa apontar para armazenamento persistente
- o bootstrap inicial agora roda migracao + seed idempotente, entao a base sobe pronta sem depender de seed manual separado
- o endpoint `/health` deve responder `{"status":"ok"}`

## Frontend oficial no Appwrite

O frontend pode rodar de duas formas:

- modo local direto: usando `VITE_API_URL`
- modo Appwrite/producao: sem `VITE_API_URL`, usando `VITE_APPWRITE_*`

Variaveis de producao:

```bash
VITE_APPWRITE_ENDPOINT=https://fra.cloud.appwrite.io/v1
VITE_APPWRITE_PROJECT_ID=69bc812600200b6d72b8
VITE_APPWRITE_FUNCTION_ID=cantinaapifn
```

O site publicado deve usar:

```bash
Build command: npm run build
Output directory: dist
Fallback file: /index.html
```

## Checklist obrigatorio antes de postar

- confirmar que `cantinafrontend` esta com deployment `ready` e `live`
- confirmar que `cantinaapifn` esta com deployment `ready`
- definir qual recurso de API e o oficial
- manter a Function como oficial e remover ou arquivar os sites `cantinaapi` e `cantinaapi2` se nao forem usados
- adicionar o dominio real do site em `Project > Platforms > Web`
- adicionar tambem o custom domain em `Sites > Domains` se for publicar com dominio proprio
- alinhar `CORS_ORIGIN` com a URL publica final do frontend
- rotacionar qualquer API key exposta em conversa, screenshot ou log

## Validacao funcional

Validacao minima de backend:

```bash
GET /health -> 200
POST /api/auth/login -> 200
GET /api/auth/me -> 200 com cookie/token valido
GET /api/admin/dashboard -> 200 para admin seed
```

Logins seed:

- Admin: `55999999901` + `1990-01-01`
- Atendente: `55999999902` + `1998-05-10`
- Cliente: `55999999903` + `2006-08-22`

## Ponto importante dos cupons

A folha A4 usa `window.location.origin` para montar o destino dos QRs.

Isso significa:

- em localhost, o QR abre localhost
- em producao, o QR abre o dominio real do frontend publicado

Entao o dominio final do frontend precisa estar definido antes de imprimir lotes para operacao real.
