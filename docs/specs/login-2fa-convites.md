# Login, 2FA, convites e auditoria de acesso

Desde 2026-12-09. Código: `lib/auth/` (fluxo em `loginFlow.ts`, regras puras em `loginCore.ts`),
`lib/mail/mailer.ts`, rotas em `app/api/auth/*` e `app/api/admin/users/*`, telas em
`app/login/*` e na aba Usuários.

## Login em duas etapas (obrigatório para todos)

1. **E-mail e senha** (`POST /api/auth/signin`). Senha certa não cria sessão: devolve um desafio
   de uso único.
2. **App autenticador** (`POST /api/auth/2fa`): código de 6 dígitos (TOTP, RFC 6238: Google
   Authenticator, Microsoft Authenticator, 1Password…) ou um código de recuperação.

- **Primeiro login** (ou depois de o admin zerar o 2FA): a tela mostra o QR code. O segredo só
  vira da conta quando um código confere. Depois a pessoa recebe **10 códigos de recuperação**,
  mostrados uma vez só. No banco fica só o sha256 deles.
- **Sessões antigas:** a sessão guarda `mfaAt`. As criadas antes do 2FA não têm esse campo e
  deixam de valer, então todo mundo entra de novo e cadastra o app.
- **Perdeu o celular:** usa um código de recuperação. Sem códigos, um admin clica em "Zerar 2FA"
  na conta. Se o único admin ficar trancado, `scripts/createAdmin.ts <email> <senha>` no servidor
  troca a senha e zera o 2FA (fica na auditoria).

## Proteções

- **Limites:** 30 tentativas de senha e 30 de código por IP a cada 15 min; 5 pedidos de "esqueci
  a senha" por IP.
- **Trava da conta:** 5 senhas erradas seguidas travam a conta por 15 min. Cada falha depois
  disso dobra a trava, até 24 h. Senha certa zera o contador.
- **Desafio do 2FA:** expira em 10 min (cadastro: 15) e aceita 5 códigos errados. Depois disso é
  preciso entrar com a senha de novo. O mesmo código TOTP não entra duas vezes
  (`totpLastCounter`).
- **Respostas iguais:** e-mail inexistente, senha errada e conta desativada recebem a mesma
  resposta, no mesmo tempo (bcrypt contra um hash fixo), e "esqueci a senha" responde sempre
  igual. Nada disso revela quem tem conta.
- **Links por e-mail:** os tokens de convite e redefinição são de uso único, e só o sha256 fica
  no banco (`AuthToken`).

## Criação de usuário (aba Usuários → Novo usuário)

Duas opções:

- **Convite por e-mail (padrão):** a conta nasce **sem senha** e não entra até a pessoa abrir o
  link. O link vale 7 dias e leva a `/login/definir-senha`, onde ela cria a própria senha.
  Reenviar invalida o link anterior.
- **Definir senha agora:** como era antes. O admin passa a senha por um canal seguro.

Nas duas, o primeiro login pede o cadastro do app autenticador.

Sem e-mail configurado (ou se o envio falhar), a tela mostra o link para o admin copiar e mandar
por um canal privado. Para quem já tem senha, o mesmo botão vira **"Enviar link de nova senha"**:
o link vale 1 h e derruba as sessões abertas. Na tela de login há **"Esqueci minha senha"**.

### E-mail (SMTP)

Configurado em Usuários → **E-mail dos convites**, com botão de teste. Os valores ficam em
IntegrationSetting `mail.*`; as variáveis `MAIL_HOST`, `MAIL_PORT`, `MAIL_SECURE`, `MAIL_USER`,
`MAIL_PASSWORD` e `MAIL_FROM_NAME` têm precedência (os mesmos nomes do NorthAffiliates, então
pode ser a mesma caixa).

Só uma **sessão de admin** grava `mail.*`. A chave de ingestão (`INGEST_SECRET`) não grava, para
que um segredo vazado não consiga desviar os links de convite. Os links usam `DASH_PUBLIC_URL`
(padrão `https://dash.thenorthscales.com`).

## Auditoria (tabela `AuthAuditLog`)

Cada linha guarda quem fez, a conta afetada (e-mail em texto, para sobreviver à exclusão), o IP,
o navegador e os detalhes. Eventos registrados:

- logins aceitos e recusados (com o motivo) e conta travada;
- 2FA: cadastro, código errado, código de recuperação usado;
- saída;
- pedido de nova senha e senha definida pelo link;
- conta criada (com senha ou por convite), convite reenviado;
- edição, com o que mudou: papel, abas que entraram e saíram, carteira;
- desativação, reativação e exclusão (com um retrato do que a conta era);
- senha trocada pelo admin, 2FA zerado, sessões encerradas.

A tela de Usuários mostra:

- **Criado por:** o admin que criou a conta, ou "sem registro" — seed do servidor
  (`ADMIN_SEED_EMAIL`), `scripts/createAdmin.ts` ou conta anterior ao registro de autoria.
- **2FA:** ativo, pendente ou convite pendente.
- **Último login:** quando e de qual IP.
- **Selos:** "Travado" e "Convite pendente".
- **Ficha de cada conta:** origem, 2FA, sessões abertas, ações (convite ou link, zerar 2FA,
  encerrar sessões) e o histórico da conta.
- **Painel "Auditoria de acesso":** todos os eventos, com filtros.

A auditoria começa a contar a partir desta versão. O que aconteceu antes está só no log do
servidor (`admin.users.create`, `auth.signin`).

## Exclusão

**Excluir** apaga a conta: as sessões, conversas do chat e tokens vão junto. A carteira que
respondia a ela fica sem líder, e a auditoria guarda o retrato da conta. Para só bloquear o
acesso, desmarque "Conta ativa".

Não dá para excluir a si mesmo nem o último admin ativo. Conta que é autora de linhas da
auditoria do antigo programa de redes (histórico guardado de propósito) é **desativada** em vez
de apagada, e a tela explica por quê.

Conta criada pelo seed (`ADMIN_SEED_EMAIL`) volta no próximo boot se for excluída enquanto essa
variável existir no `.env`.
