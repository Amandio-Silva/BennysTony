# Benny's

Calculadora da oficina com contas de mecânico e painel de admin.

- **Mecânico**: entra, escolhe as peças e carrega em "Registar serviço".
- **Admin**: também tem a calculadora. Cria e elimina mecânicos, vê o total de cada um, o total da oficina e todos os serviços.

## Pôr online na Vercel

1. Em https://vercel.com/new importa este repositório e carrega em Deploy.
2. No projeto, abre **Storage**, cria uma base de dados **Neon (Postgres)** e liga-a ao projeto. Isto cria a variável `DATABASE_URL`.
3. Em **Settings > Environment Variables** cria `ADMIN_USER` e `ADMIN_PASSWORD` (mínimo 8 caracteres).
4. Em **Deployments**, faz **Redeploy** do último.

As tabelas são criadas sozinhas. Cada `git push` para `main` publica uma versão nova.

A password do admin muda-se na Vercel, na variável `ADMIN_PASSWORD`, seguida de Redeploy. Nunca a ponhas no código.

## Parte do mecânico

A conta admin aparece com o nome `OWNER`, em `api/index.js`, e recebe como qualquer mecânico.

Cada mecânico recebe 50% do lucro: o que cobrou menos o custo das peças. A percentagem é `SHARE`, em `public/calc.js`. Os custos originais estão em `lib/costs.js` e mudam-se no separador **Preços**; um custo em branco conta como 0. Os serviços registados antes desta regra não têm custo guardado e continuam a pagar 50% do que foi faturado. Paga-se por semana (segunda a domingo, hora de Lisboa), depois de fechar. Cada pagamento e anulação fica no registo.

## Mudar preços

No separador **Preços** da conta admin. Os serviços já registados mantêm o preço antigo. Os valores em `public/calc.js` são só os originais.

## Testar no computador

Copia `.env.example` para `.env`, preenche e corre `npm install` e `npm run dev`.
