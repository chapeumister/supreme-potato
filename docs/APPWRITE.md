# Appwrite

## Projeto

Configuracao atual deste projeto no Appwrite:

- endpoint: `https://fra.cloud.appwrite.io/v1`
- project id: `69bc812600200b6d72b8`
- frontend oficial: `cantinafrontend`
- backend oficial: `cantinaapifn`

URL publica atual do frontend:

- `https://69bd83cfda872d57f845.appwrite.network/`

## Arquitetura

O deploy em producao esta dividido assim:

- `Appwrite Sites`: publica o frontend Vite/PWA
- `Appwrite Functions`: publica o backend Node/Express adaptado para Function
- o frontend chama a API pela rota de `executions` da Function

Arquivos principais da integracao:

- [appwrite.config.json](/C:/Users/viniNotebook/Desktop/Cantina/cafe-cantina/appwrite.config.json)
- [backend-ts/src/appwrite-function.ts](/C:/Users/viniNotebook/Desktop/Cantina/cafe-cantina/backend-ts/src/appwrite-function.ts)
- [backend-ts/src/bootstrap.ts](/C:/Users/viniNotebook/Desktop/Cantina/cafe-cantina/backend-ts/src/bootstrap.ts)
- [frontend/src/lib/api.ts](/C:/Users/viniNotebook/Desktop/Cantina/cafe-cantina/frontend/src/lib/api.ts)

## Recursos publicados

### Frontend

Site oficial:

- nome: `Cafe Cantina Frontend`
- id: `cantinafrontend`
- framework: `vite`
- build command: `npm run build`
- output directory: `dist`
- fallback file: `/index.html`

### Backend

Function oficial:

- nome: `Cafe Cantina API Function`
- id: `cantinaapifn`
- runtime: `node-22`
- entrypoint: `dist/appwrite-function.js`
- build command: `npm ci --include=dev && npm run build`

## Variaveis

### Frontend em producao

O frontend em producao deve usar o modo Appwrite.

Variaveis:

```bash
VITE_APPWRITE_ENDPOINT=https://fra.cloud.appwrite.io/v1
VITE_APPWRITE_PROJECT_ID=69bc812600200b6d72b8
VITE_APPWRITE_FUNCTION_ID=cantinaapifn
```

Observacao:

- em producao, nao definir `VITE_API_URL`
- se `VITE_API_URL` existir, o frontend entra no modo de API direta

### Backend em producao

Variaveis minimas esperadas:

```bash
NODE_ENV=production
JWT_SECRET=defina-um-segredo-forte
COOKIE_SECURE=true
CORS_ORIGIN=https://69bd83cfda872d57f845.appwrite.network
DB_PATH=/mnt/data/cafe_cantina.sqlite
```

Observacoes:

- `DB_PATH` precisa apontar para armazenamento persistente
- `CORS_ORIGIN` precisa refletir a URL publica real do frontend
- o bootstrap da aplicacao faz migracao + seed idempotente na subida

## Deploy do frontend

Passos usados neste projeto:

```bash
cd frontend
npm run build
```

Gerar pacote para upload sem `.env` local:

```bash
tar --exclude=.env --exclude=dist --exclude=node_modules -czf output/frontend-appwrite.tar.gz -C frontend .
```

Fazer upload no Site `cantinafrontend` com ativacao:

- criar deployment manual
- usar `activate=true`
- aguardar status `ready`

## Deploy do backend

Passos usados neste projeto:

```bash
cd backend-ts
npm test
npm run build
```

Publicar a Function com:

- runtime `node-22`
- entrypoint `dist/appwrite-function.js`
- build command `npm ci --include=dev && npm run build`

## Validacao funcional

Validacao minima de backend:

```bash
GET /health -> 200
POST /api/auth/login -> 200
GET /api/auth/me -> 200 com token/cookie valido
GET /api/admin/dashboard -> 200 para admin
```

Logins seed:

- Admin: `55999999901` + `1990-01-01`
- Atendente: `55999999902` + `1998-05-10`
- Cliente: `55999999903` + `2006-08-22`

## Checklist de producao

- confirmar que o Site `cantinafrontend` esta `live`
- confirmar que o deployment atual do Site esta `ready`
- confirmar que a Function `cantinaapifn` esta `ready`
- manter a Function como backend oficial
- remover ou arquivar `cantinaapi` e `cantinaapi2` se nao forem mais usados
- adicionar a URL publica do frontend em `Project > Platforms > Web`
- configurar `Sites > Domains` se houver dominio proprio
- revisar `CORS_ORIGIN` para combinar com a URL final
- rotacionar qualquer API key que tenha sido exposta

## Observacoes operacionais

- a folha A4 monta os links de QR com `window.location.origin`
- isso significa que os cupons impressos sempre vao apontar para o dominio do frontend publicado
- antes de operar em producao real, confirme que o dominio final do site e o dominio que deve aparecer nos QRs
