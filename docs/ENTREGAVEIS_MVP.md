# Cafe Cantina - Entregaveis MVP (versao sem Python)

## 1. Arquitetura tecnica proposta
- Frontend PWA mobile-first em React.
- Backend API em Node.js + TypeScript (Express).
- SQLite local com `better-sqlite3`.
- Regras de fidelidade centralizadas no servidor.
- Sessao por cookie HTTP-only com JWT.

## 2. Estrutura de pastas
```txt
cafe-cantina/
  backend-ts/
    src/
      auth.ts
      config.ts
      db.ts
      loyalty.ts
      seed.ts
      server.ts
  frontend/
    src/
      components/
      pages/
      lib/
  docs/
```

## 3. Modelagem de dados / schema
Tabelas:
- `users`
- `customer_profiles`
- `locations`
- `coffee_transactions`
- `reward_redemptions`
- `qr_coupons`
- `campaigns`
- `campaign_tickets`
- `audit_logs`

## 4. Fluxos principais
- Cadastro cliente: telefone unico + nascimento.
- Pontuacao oficial por cupom QR avulso impresso: cliente recebe no balcao e resgata depois.
- Landing publica preparada para entrada via bio do Instagram da cantina.
- Lote administrativo em folha A4 para impressao, recorte e distribuicao no caixa.
- Fechou bloco de 10 cafes pagos: gera 1 cafe gratis.
- Campanha ativa: bloco de 10 dentro da campanha gera 1 ficha.
- Resgate de cafe gratis: 1 ou mais por vez, via busca rapida por telefone + nascimento.

## 5. Plano de autenticacao
- Login MVP: `telefone + data_nascimento`.
- Token JWT no cookie `access_token`.
- Guardas de rota por perfil (`customer`, `attendant`, `admin`).
- Estrutura pronta para evoluir a PIN/OTP.

## 6. Plano de UI/UX
- Mobile-first, cards grandes, botao touch-friendly.
- Visual jovem e rapido com paleta azul/verde/laranja/coral.
- Feedback forte em ganho de ponto e resgate concluido.
- Operacao de balcao focada em entregar cupom e resgatar gratis, sem pontuacao manual em fila.
- Identidade visual menos generica, com linguagem de cupom, bilhete e impressao utilitaria.

## 7. Componentes principais
- `Shell`, `Card`, botao principal/secundario.
- Telas cliente: landing, cadastro, login, home, resgatar cupom, historico.
- Tela publica de cupom: validacao do QR e redirecionamento para login/cadastro quando necessario.
- Tela atendente: busca e resgate de cafes gratis.
- Tela admin: dashboard, campanhas, lotes de cupons, impressao A4, ajustes, relatorios.

## 8. Regras formalizadas
- `1 cafe pago = 1 ponto`.
- `10 cafes pagos = 1 cafe gratis`.
- `cafes gratis acumulam`.
- `resgate multiplo permitido`.
- `cupom avulso`: unico, single-use, sem expiracao por data.
- `cupom avulso` e o fluxo oficial de pontuacao do MVP no balcao.
- Status cupom: `available`, `redeemed`, `canceled`.
- Campanha sazonal: ativa/desativa por admin.

## 9. Implementacao backend
Arquivos:
- [server.ts](/C:/Users/viniNotebook/Desktop/Cantina/cafe-cantina/backend-ts/src/server.ts)
- [db.ts](/C:/Users/viniNotebook/Desktop/Cantina/cafe-cantina/backend-ts/src/db.ts)
- [loyalty.ts](/C:/Users/viniNotebook/Desktop/Cantina/cafe-cantina/backend-ts/src/loyalty.ts)
- [auth.ts](/C:/Users/viniNotebook/Desktop/Cantina/cafe-cantina/backend-ts/src/auth.ts)

## 10. Implementacao frontend
Arquivos:
- [App.tsx](/C:/Users/viniNotebook/Desktop/Cantina/cafe-cantina/frontend/src/App.tsx)
- [styles.css](/C:/Users/viniNotebook/Desktop/Cantina/cafe-cantina/frontend/src/styles.css)
- [LandingPage.tsx](/C:/Users/viniNotebook/Desktop/Cantina/cafe-cantina/frontend/src/pages/LandingPage.tsx)
- [CustomerHomePage.tsx](/C:/Users/viniNotebook/Desktop/Cantina/cafe-cantina/frontend/src/pages/CustomerHomePage.tsx)
- [AttendantPage.tsx](/C:/Users/viniNotebook/Desktop/Cantina/cafe-cantina/frontend/src/pages/AttendantPage.tsx)
- [AdminPage.tsx](/C:/Users/viniNotebook/Desktop/Cantina/cafe-cantina/frontend/src/pages/AdminPage.tsx)
- [PublicCouponRedeemPage.tsx](/C:/Users/viniNotebook/Desktop/Cantina/cafe-cantina/frontend/src/pages/PublicCouponRedeemPage.tsx)
- [CouponBatchPrintPage.tsx](/C:/Users/viniNotebook/Desktop/Cantina/cafe-cantina/frontend/src/pages/CouponBatchPrintPage.tsx)

## 11. Modulo de acesso publico ao cupom
- Cada QR impresso aponta para `/coupon/:code`.
- Se o cliente nao estiver autenticado, o sistema leva para login/cadastro e depois volta ao cupom.
- Se o cupom estiver valido, o resgate gera exatamente `+1 cafe pago`.
- O fluxo bloqueia reuso, cancelamento e tentativa duplicada no servidor.

## 12. Modulo de QR avulso
- Geracao em lote (`100`, `500`, `1000`) no admin com `coupon_batches`.
- Cada cupom = 1 ponto e uso unico.
- Cliente resgata em rota publica `/coupon/:code` e confirmacao via `POST /api/customer/redeem-coupon`.
- Uso duplo bloqueado no servidor.
- Admin pode abrir folha A4 por lote e exportar CSV para conferência.

## 13. Painel do atendente
- Busca por telefone.
- Resgate de cafes gratis com quantidade configuravel.
- Fluxo simplificado para balcão: localizar cliente e concluir resgate rapido.

## 14. Painel admin
- KPIs gerais.
- Criar/ativar/desativar campanhas.
- Gerar/exportar/cancelar cupons.
- Gerar lotes imprimiveis em folha A4 com grade pronta para corte.
- Ajuste manual de pontuacao.
- Relatorios por unidade/campanha.

## 15. Seed de dados
Arquivo:
- [seed.ts](/C:/Users/viniNotebook/Desktop/Cantina/cafe-cantina/backend-ts/src/seed.ts)

Cria:
- 3 unidades
- admin, atendente, cliente demo
- campanha inicial
- historico inicial de pontos

## 16. Rodar local
Backend:
1. `cd backend-ts`
2. `copy .env.example .env`
3. `npm install`
4. `npm run seed`
5. `npm run dev`

Frontend:
1. `cd frontend`
2. `copy .env.example .env`
3. `npm install`
4. `npm run dev`

## 17. Deploy sugerido
- Backend: Docker em Render/Railway/Fly.io com volume persistente para SQLite.
- Frontend: Vercel/Netlify.
- Ver [DEPLOY.md](/C:/Users/viniNotebook/Desktop/Cantina/cafe-cantina/docs/DEPLOY.md) para o fluxo completo.
- V1.1: migrar para Postgres sem mudar contrato de API.

## 18. Proximos passos V2
- PIN/OTP.
- Sorteio automatizado por campanha.
- Scanner QR mais robusto com fallback amplo.
- Integração opcional com caixa.
- Notificacoes push.
