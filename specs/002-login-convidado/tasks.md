# Tasks 002 — Implementar o login do usuário convidado

- Spec: specs/002-login-convidado/spec.md
- Plano: specs/002-login-convidado/plan.md

A ordem é o módulo de login, a tela, o banco da prova, os cenários 1 a 8, os cenários 9 a 15 e a limpeza. Cada item é uma entrega da seção Ordem do plano. Nenhum item está feito.

## T1

- Id: T1
- Entrega: Acrescentar `pg`, `zod` e `@nestjs/authentication` no `back-end`, e gravar o módulo de login, o schema estrito do corpo, o SQL parametrizado de `users` e de `EXISTS` em `registrations`, e o filtro do envelope.
- Pronto quando: os Cenários 1 a 8 da spec, que este código cumpre:

Cenário 1 — Login sem cadastro salvo

> - Dado: `users.email = convidado@exemplo.com` e `password_hash` que confere com `senha-exemplo`. Nenhuma linha em `registrations` para esse usuário.
> - Quando: `POST /v1/auth/login` com `{"email":"convidado@exemplo.com","password":"senha-exemplo"}`, sem `Authorization`.
> - Então: **200**. O JSON tem `token` string não vazia e `has_registration` `false`. O corpo não traz senha, `password_hash` nem `storage_key`.
> - E: o mesmo `POST` com `Authorization` inválido também responde **200** com `has_registration` `false`.
> - E: `users` e `registrations` não ganham linha.

Cenário 2 — Login com cadastro salvo

> - Dado: a conta do cenário 1 e uma linha em `registrations` com esse `user_id` e `truth_declared_at` preenchido.
> - Quando: o mesmo `POST` do cenário 1, com a senha que confere.
> - Então: **200**, `token` string não vazia e `has_registration` `true`. O corpo não traz senha, `password_hash` nem `storage_key`.
> - E: a linha em `registrations` permanece a mesma. Nenhuma linha nova em `users`.

Cenário 3 — Senha que não confere

> - Dado: a conta do cenário 1.
> - Quando: `POST /v1/auth/login` com o e-mail dessa conta e `password` `outra-senha`.
> - Então: **401**. `error.code` é `invalid_credentials`, `error.message` é `E-mail ou senha inválidos.`, e `error.fields` está ausente. Não há `token`.
> - E: `users` permanece como estava.

Cenário 4 — Conta inexistente, mesma resposta

> - Dado: não existe `users.email = ausente@exemplo.com`.
> - Quando: `POST /v1/auth/login` com `{"email":"ausente@exemplo.com","password":"senha-exemplo"}`.
> - Então: **401**, com o mesmo `error.code` e a mesma `error.message` do cenário 3, e `error.fields` ausente. O corpo não diz que a conta não existe.
> - E: nenhuma linha é inserida em `users`.

Cenário 5 — E-mail e senha vazios ou ausentes

> - Dado: a conta do cenário 1.
> - Quando: `POST /v1/auth/login` com `{"email":"","password":""}`.
> - Então: **400**. `error.code` é `validation_error`, `error.message` é `Há campos inválidos.`, e `error.fields` lista `email` e `password`, cada um com `message` `Campo obrigatório.`
> - E: `POST` com corpo `{}` tem o mesmo status, o mesmo `error.code`, a mesma `error.message` e os mesmos dois campos.
> - E: a resposta não é **401**.

Cenário 6 — E-mail sem formato válido

> - Dado: a conta do cenário 1.
> - Quando: `POST /v1/auth/login` com `{"email":"sem-arroba","password":"senha-exemplo"}`.
> - Então: **400**, `validation_error`, `error.message` `Há campos inválidos.`, e `error.fields` inclui `name` `email` com `message` `E-mail inválido.`
> - E: a resposta não é **401** e não há `token`.

Cenário 7 — Senha vazia com e-mail preenchido

> - Dado: a conta do cenário 1.
> - Quando: `POST /v1/auth/login` com `{"email":"convidado@exemplo.com","password":""}`.
> - Então: **400**, `validation_error`, e `error.fields` inclui `password` com `message` `Campo obrigatório.`
> - E: a resposta não é **401**.

Cenário 8 — Campo que o contrato não lista

> - Dado: a conta do cenário 1.
> - Quando: `POST /v1/auth/login` com `email`, `password` que confere e um campo `extra`.
> - Então: **400**, `error.code` `validation_error`, `error.message` `Há campos inválidos.`
> - E: não há `token`. `users` e `registrations` permanecem como estavam.

- Fora deste item: a tela, o encaminhamento de `/v1`, o banco `confere_login_prova`, o arquivo `back-end/test/auth-login.e2e-spec.ts` e a execução dos cenários 1 a 15. Pipe ou filtro só em `back-end/src/main.ts`. Guard global que leia `Authorization`. Regravar `password_hash`. ORM, migration, tabela, seed de convite, logout, renovação, e rotas de cadastro, CEP, arquivo ou envio. Alterar a spec, o plano, `db/migrations/001-tabelas-v1.sql`, `specs/001-tabelas-v1/`, os documentos em `docs/`, `docker-compose.yml`, `.env.example`, `back-end/src/main.ts`, `back-end/src/app.controller.ts`, `back-end/src/app.service.ts`, `back-end/src/app.controller.spec.ts`, `back-end/test/app.e2e-spec.ts` e `front-end/`.

## T2

- Id: T2
- Entrega: Gravar a tela de login em `/`, o marcador da Home vazia ou da Home com cadastro em `/home`, e o encaminhamento de `/v1` do Next para o Nest.
- Pronto quando: os Cenários 9 a 15 da spec, que esta tela cumpre:

Cenário 9 — Tela abre a Home vazia

> - Dado: a conta do cenário 1, a pessoa na tela de login, sem token guardado.
> - Quando: ela informa `convidado@exemplo.com` e `senha-exemplo` e envia.
> - Então: o cliente chama `POST /v1/auth/login`, guarda o `token` do **200** e sai da tela de login para a Home vazia.
> - E: a Home com cadastro não é a tela aberta. O `token` guardado é o `token` desse **200**. `has_registration` desse **200** é `false`.

Cenário 10 — Tela abre a Home com cadastro

> - Dado: a conta do cenário 2, a pessoa na tela de login, sem token guardado.
> - Quando: ela informa o e-mail e a senha que confere e envia.
> - Então: o cliente guarda o `token` do **200** e sai da tela de login para a Home com cadastro.
> - E: a Home vazia não é a tela aberta. `has_registration` desse **200** é `true`.

Cenário 11 — Tela bloqueia e-mail ou senha vazios

> - Dado: a pessoa na tela de login, sem token.
> - Quando: ela tenta enviar com e-mail vazio, com senha vazia, ou com os dois vazios.
> - Então: `POST /v1/auth/login` não é chamado. Ela continua na tela de login, sem token.

Cenário 12 — Tela indica e-mail inválido

> - Dado: a pessoa na tela de login, sem token.
> - Quando: ela informa o e-mail `sem-arroba`, informa uma senha e envia.
> - Então: ela continua sem token. A tela indica o e-mail inválido com o texto `E-mail inválido.`

Cenário 13 — Tela não revela se a conta existe

> - Dado: a conta do cenário 1 e, em separado, a ausência da conta do cenário 4. A pessoa está na tela de login, sem token.
> - Quando: ela envia a senha `outra-senha` para `convidado@exemplo.com` e, noutro envio, `senha-exemplo` para `ausente@exemplo.com`.
> - Então: nos dois envios ela permanece na tela de login, sem token. A mensagem mostrada é a mesma, `E-mail ou senha inválidos.`

Cenário 14 — Sem sessão, a entrada é o login

> - Dado: nenhum token guardado no cliente.
> - Quando: a pessoa abre o Confere.
> - Então: a tela aberta é a de login. A Home vazia e a Home com cadastro não abrem.

Cenário 15 — Criar conta e esqueci a senha

> - Dado: a tela de login e a conta do cenário 1.
> - Quando: a pessoa aciona criar conta e aciona esqueci a senha, se esses controles estiverem na tela.
> - Então: nenhuma linha nova entra em `users`, `password_hash` da conta existente não muda, nenhum `token` é guardado e a Home não abre.
> - E: o cliente não chama rota de criar conta nem rota de recuperar senha.

- Fora deste item: o módulo de login, as dependências do Nest, o banco `confere_login_prova`, subir Nest na porta 3000 ou Next na porta 3001, e a execução dos cenários 1 a 15. Checklist, **Iniciar cadastro**, seções, status, histórico, download, e as rotas `GET /v1/registrations/me`, `GET /v1/postal-codes`, `POST /v1/registrations`, `GET /v1/files` e `GET /v1/registrations/me/email-sends`. Controles de criar conta e de esqueci a senha. Alterar a spec, o plano, `front-end/app/layout.tsx`, `db/migrations/001-tabelas-v1.sql` e o `back-end`.

## T3

- Id: T3
- Entrega: Subir o `postgres` do compose, criar `confere_login_prova` vazio e aplicar `db/migrations/001-tabelas-v1.sql` uma vez.
- Pronto quando: a Ordem 3 e a Prova do plano. O serviço `postgres` do compose está no ar, imagem `postgres:18`, e `SHOW server_version_num` é maior ou igual a `130000`. O banco `confere_login_prova` existe, foi criado vazio, e recebeu `db/migrations/001-tabelas-v1.sql` uma vez. `DATABASE_URL` da prova aponta para esse banco. O banco `confere` do volume não recebeu o script.
- Fora deste item: os cenários 1 a 15, gravar o módulo, gravar a tela, escrever `back-end/test/auth-login.e2e-spec.ts`, `DROP DATABASE`, editar `db/migrations/001-tabelas-v1.sql`, a spec, o plano, `docker-compose.yml` e `.env.example`.

## T4

- Id: T4
- Entrega: Gravar e executar os cenários 1 a 8 no Supertest, em `back-end/test/auth-login.e2e-spec.ts`, com `PasswordHasher` em `logN: 10`.
- Pronto quando: os Cenários 1 a 8 da spec, executados. A forma de execução é a da seção Prova do plano; o critério de passou é o texto abaixo.

Cenário 1 — Login sem cadastro salvo

> - Dado: `users.email = convidado@exemplo.com` e `password_hash` que confere com `senha-exemplo`. Nenhuma linha em `registrations` para esse usuário.
> - Quando: `POST /v1/auth/login` com `{"email":"convidado@exemplo.com","password":"senha-exemplo"}`, sem `Authorization`.
> - Então: **200**. O JSON tem `token` string não vazia e `has_registration` `false`. O corpo não traz senha, `password_hash` nem `storage_key`.
> - E: o mesmo `POST` com `Authorization` inválido também responde **200** com `has_registration` `false`.
> - E: `users` e `registrations` não ganham linha.

Cenário 2 — Login com cadastro salvo

> - Dado: a conta do cenário 1 e uma linha em `registrations` com esse `user_id` e `truth_declared_at` preenchido.
> - Quando: o mesmo `POST` do cenário 1, com a senha que confere.
> - Então: **200**, `token` string não vazia e `has_registration` `true`. O corpo não traz senha, `password_hash` nem `storage_key`.
> - E: a linha em `registrations` permanece a mesma. Nenhuma linha nova em `users`.

Cenário 3 — Senha que não confere

> - Dado: a conta do cenário 1.
> - Quando: `POST /v1/auth/login` com o e-mail dessa conta e `password` `outra-senha`.
> - Então: **401**. `error.code` é `invalid_credentials`, `error.message` é `E-mail ou senha inválidos.`, e `error.fields` está ausente. Não há `token`.
> - E: `users` permanece como estava.

Cenário 4 — Conta inexistente, mesma resposta

> - Dado: não existe `users.email = ausente@exemplo.com`.
> - Quando: `POST /v1/auth/login` com `{"email":"ausente@exemplo.com","password":"senha-exemplo"}`.
> - Então: **401**, com o mesmo `error.code` e a mesma `error.message` do cenário 3, e `error.fields` ausente. O corpo não diz que a conta não existe.
> - E: nenhuma linha é inserida em `users`.

Cenário 5 — E-mail e senha vazios ou ausentes

> - Dado: a conta do cenário 1.
> - Quando: `POST /v1/auth/login` com `{"email":"","password":""}`.
> - Então: **400**. `error.code` é `validation_error`, `error.message` é `Há campos inválidos.`, e `error.fields` lista `email` e `password`, cada um com `message` `Campo obrigatório.`
> - E: `POST` com corpo `{}` tem o mesmo status, o mesmo `error.code`, a mesma `error.message` e os mesmos dois campos.
> - E: a resposta não é **401**.

Cenário 6 — E-mail sem formato válido

> - Dado: a conta do cenário 1.
> - Quando: `POST /v1/auth/login` com `{"email":"sem-arroba","password":"senha-exemplo"}`.
> - Então: **400**, `validation_error`, `error.message` `Há campos inválidos.`, e `error.fields` inclui `name` `email` com `message` `E-mail inválido.`
> - E: a resposta não é **401** e não há `token`.

Cenário 7 — Senha vazia com e-mail preenchido

> - Dado: a conta do cenário 1.
> - Quando: `POST /v1/auth/login` com `{"email":"convidado@exemplo.com","password":""}`.
> - Então: **400**, `validation_error`, e `error.fields` inclui `password` com `message` `Campo obrigatório.`
> - E: a resposta não é **401**.

Cenário 8 — Campo que o contrato não lista

> - Dado: a conta do cenário 1.
> - Quando: `POST /v1/auth/login` com `email`, `password` que confere e um campo `extra`.
> - Então: **400**, `error.code` `validation_error`, `error.message` `Há campos inválidos.`
> - E: não há `token`. `users` e `registrations` permanecem como estavam.

- Fora deste item: os cenários 9 a 15, a tela, reescrever o módulo para afrouxar o contrato, `DROP DATABASE confere_login_prova`, e editar a spec, o plano ou `db/migrations/001-tabelas-v1.sql`. Se um cenário falha, o chat para e relata.

## T5

- Id: T5
- Entrega: Subir o Nest na porta 3000 e o Next na porta 3001, e executar os cenários 9 a 15 no navegador em `http://localhost:3001`.
- Pronto quando: os Cenários 9 a 15 da spec, executados. A forma de execução é a da seção Prova do plano; o critério de passou é o texto abaixo.

Cenário 9 — Tela abre a Home vazia

> - Dado: a conta do cenário 1, a pessoa na tela de login, sem token guardado.
> - Quando: ela informa `convidado@exemplo.com` e `senha-exemplo` e envia.
> - Então: o cliente chama `POST /v1/auth/login`, guarda o `token` do **200** e sai da tela de login para a Home vazia.
> - E: a Home com cadastro não é a tela aberta. O `token` guardado é o `token` desse **200**. `has_registration` desse **200** é `false`.

Cenário 10 — Tela abre a Home com cadastro

> - Dado: a conta do cenário 2, a pessoa na tela de login, sem token guardado.
> - Quando: ela informa o e-mail e a senha que confere e envia.
> - Então: o cliente guarda o `token` do **200** e sai da tela de login para a Home com cadastro.
> - E: a Home vazia não é a tela aberta. `has_registration` desse **200** é `true`.

Cenário 11 — Tela bloqueia e-mail ou senha vazios

> - Dado: a pessoa na tela de login, sem token.
> - Quando: ela tenta enviar com e-mail vazio, com senha vazia, ou com os dois vazios.
> - Então: `POST /v1/auth/login` não é chamado. Ela continua na tela de login, sem token.

Cenário 12 — Tela indica e-mail inválido

> - Dado: a pessoa na tela de login, sem token.
> - Quando: ela informa o e-mail `sem-arroba`, informa uma senha e envia.
> - Então: ela continua sem token. A tela indica o e-mail inválido com o texto `E-mail inválido.`

Cenário 13 — Tela não revela se a conta existe

> - Dado: a conta do cenário 1 e, em separado, a ausência da conta do cenário 4. A pessoa está na tela de login, sem token.
> - Quando: ela envia a senha `outra-senha` para `convidado@exemplo.com` e, noutro envio, `senha-exemplo` para `ausente@exemplo.com`.
> - Então: nos dois envios ela permanece na tela de login, sem token. A mensagem mostrada é a mesma, `E-mail ou senha inválidos.`

Cenário 14 — Sem sessão, a entrada é o login

> - Dado: nenhum token guardado no cliente.
> - Quando: a pessoa abre o Confere.
> - Então: a tela aberta é a de login. A Home vazia e a Home com cadastro não abrem.

Cenário 15 — Criar conta e esqueci a senha

> - Dado: a tela de login e a conta do cenário 1.
> - Quando: a pessoa aciona criar conta e aciona esqueci a senha, se esses controles estiverem na tela.
> - Então: nenhuma linha nova entra em `users`, `password_hash` da conta existente não muda, nenhum `token` é guardado e a Home não abre.
> - E: o cliente não chama rota de criar conta nem rota de recuperar senha.

- Fora deste item: os cenários 1 a 8 no Supertest, reescrever a tela ou o módulo para afrouxar o contrato, conteúdo de Home fora do marcador, `DROP DATABASE confere_login_prova`, e editar a spec, o plano ou `db/migrations/001-tabelas-v1.sql`. Se um cenário falha, o chat para e relata.

## T6

- Id: T6
- Entrega: Rodar de novo o e2e já existente de `GET /` e apagar `confere_login_prova`.
- Pronto quando: a Ordem 6 e o fecho da Prova do plano. O e2e já existente de `GET /` em `back-end/test/app.e2e-spec.ts` rodou de novo, sem edição desse arquivo. `confere_login_prova` foi apagado com `DROP DATABASE`, depois de as sessões nesse banco terem fechado.
- Fora deste item: os cenários 1 a 15, corrigir o `GET /` ou o módulo de login, e editar a spec, o plano, `back-end/test/app.e2e-spec.ts` ou `db/migrations/001-tabelas-v1.sql`. Se o e2e falha, o chat para e relata.

## Verificação final

Chat separado. Executa os quinze cenários da spec e não corrige nada nesse turno.

Pronto quando, definição de pronto da spec:

> Os quinze cenários passaram: o `POST /v1/auth/login` no NestJS e a tela de login no Next.js, sobre o schema da v1 já aplicado. Nenhum item de fora de escopo foi implementado.

Esse turno não corrige código, spec, plano nem documentos.
