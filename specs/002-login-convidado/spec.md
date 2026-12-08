# Spec 002 — Implementar o login do usuário convidado

- Task: https://app.clickup.com/t/86e42nn7w
- Objetivo: A pessoa convidada autentica com e-mail e senha, recebe o token e `has_registration`, e a tela abre a Home vazia ou a Home com cadastro conforme esse indicador.
- Fontes: `specs/constitution.md` (arquivo ausente no repositório; nenhuma regra de constituição entrou nesta spec), `docs/prd.md`, `docs/documento-requisitos.md`, `docs/documentacao-endpoints.md`, `docs/modelo-banco.md`, descrição da task [Implementar o login do usuário convidado](https://app.clickup.com/t/86e42nn7w)

## Dentro do escopo

`POST /v1/auth/login` no NestJS (`back-end`), como em `docs/documentacao-endpoints.md`, lendo `users.email`, `users.password_hash` e a existência de linha em `registrations` para esse usuário.

A tela de login no Next.js (`front-end`): envia e-mail e senha, guarda o token devolvido, abre a Home vazia quando `has_registration` é `false` e a Home com cadastro quando `has_registration` é `true`. Sem sessão, a pessoa permanece no login. Criar conta e esqueci a senha não cumprem ação.

A conta usada no login já existe. Esta spec não cria essa linha.

## Fora do escopo

- Schema, migration e qualquer tabela nova, inclusive tabela de sessão. O DDL permanece o da spec 001.
- Convite e seed de usuário. Criar conta e recuperar senha.
- Logout e renovação de token.
- Conteúdo da Home vazia: checklist dos 4 documentos e **Iniciar cadastro** (task do primeiro cadastro, R02–R04), inclusive `GET /v1/postal-codes/{postal_code}` e `POST /v1/registrations`.
- Conteúdo da Home com cadastro: seções, status de envio, histórico e download (task da consulta, R05), inclusive `GET /v1/registrations/me`, `GET /v1/files/{id}` e `GET /v1/registrations/me/email-sends`.
- Edição (R06), exclusão (R07) e envio por e-mail (R08).
- Escolha de ORM.

As rotas autenticadas acima continuam com a regra já fechada de `Authorization: Bearer` e **401** `unauthenticated`. Esta task não as implementa.

## Decisões já fechadas

| Decisão | Escolha |
| --- | --- |
| Rota | `POST /v1/auth/login`, `Content-Type: application/json`, autenticação nenhuma |
| Sucesso | **200** com `token` (string opaca) e `has_registration` (boolean) |
| `has_registration` | `true` quando existe linha em `registrations` para o `user_id`; `false` quando não existe |
| Credencial que não autentica | E-mail em formato válido e senha preenchida, conta inexistente ou senha que não confere: **401**, `error.code = invalid_credentials`, `error.message = E-mail ou senha inválidos.` A resposta é a mesma nos dois casos e `error.fields` não vem |
| E-mail ou senha ausentes ou vazios | **400**, `error.code = validation_error`, `error.message = Há campos inválidos.`, `fields[].message = Campo obrigatório.` para cada um |
| E-mail em formato inválido | **400**, `validation_error`, `error.message = Há campos inválidos.`, campo `email` com `E-mail inválido.` |
| Parte que o contrato não lista | **400** `validation_error` |
| O que não sai no corpo | senha em claro, `password_hash`, `storage_key` |
| Sessão | O cliente reenvia `Authorization: Bearer` com o `token` do login. Sessão ausente, token inválido ou sessão que a implementação considera expirada: a pessoa volta ao login. Nas rotas autenticadas, a resposta é **401** `unauthenticated`, `error.message = Sessão ausente ou expirada.` |
| Conta | Já criada por convite. Esta rota não insere em `users` nem em `registrations` |
| Senha | Comparada com `users.password_hash`. O banco não guarda senha em claro |
| Onde está o cadastro | Presença ou ausência de `registrations` para o `user_id`. Não há tabela de sessão no modelo |
| Tela, campos vazios | O envio fica bloqueado até e-mail e senha estarem preenchidos. O `POST` não sai |
| Criar conta e esqueci a senha | Sem comportamento na v1 e sem rota |
| Onde o código mora | NestJS em `back-end`, Next.js em `front-end` |

## Decisões em aberto

Nenhuma.

O prazo do token não está publicado. O efeito já está fechado: sessão ausente ou tratada como expirada devolve a pessoa ao login, com **401** `unauthenticated` na rota autenticada. Os cenários abaixo não usam uma duração.

O contrato não nomeia o algoritmo de `password_hash`, não publica a gramática de e-mail além de «formato válido» e do exemplo `convidado@exemplo.com`, e diz que a forma interna do token (JWT ou outra) não faz parte do contrato. Os cenários usam só o que esses documentos já nomeiam.

## Cenários de aceite

Cada cenário usa só o próprio Dado. A conta, quando o Dado a cita, já está em `users`. «Confere» significa que a senha informada corresponde a `password_hash` daquela linha.

### Cenário 1 — Login sem cadastro salvo

- Dado: `users.email = convidado@exemplo.com` e `password_hash` que confere com `senha-exemplo`. Nenhuma linha em `registrations` para esse usuário.
- Quando: `POST /v1/auth/login` com `{"email":"convidado@exemplo.com","password":"senha-exemplo"}`, sem `Authorization`.
- Então: **200**. O JSON tem `token` string não vazia e `has_registration` `false`. O corpo não traz senha, `password_hash` nem `storage_key`.
- E: o mesmo `POST` com `Authorization` inválido também responde **200** com `has_registration` `false`.
- E: `users` e `registrations` não ganham linha.

### Cenário 2 — Login com cadastro salvo

- Dado: a conta do cenário 1 e uma linha em `registrations` com esse `user_id` e `truth_declared_at` preenchido.
- Quando: o mesmo `POST` do cenário 1, com a senha que confere.
- Então: **200**, `token` string não vazia e `has_registration` `true`. O corpo não traz senha, `password_hash` nem `storage_key`.
- E: a linha em `registrations` permanece a mesma. Nenhuma linha nova em `users`.

### Cenário 3 — Senha que não confere

- Dado: a conta do cenário 1.
- Quando: `POST /v1/auth/login` com o e-mail dessa conta e `password` `outra-senha`.
- Então: **401**. `error.code` é `invalid_credentials`, `error.message` é `E-mail ou senha inválidos.`, e `error.fields` está ausente. Não há `token`.
- E: `users` permanece como estava.

### Cenário 4 — Conta inexistente, mesma resposta

- Dado: não existe `users.email = ausente@exemplo.com`.
- Quando: `POST /v1/auth/login` com `{"email":"ausente@exemplo.com","password":"senha-exemplo"}`.
- Então: **401**, com o mesmo `error.code` e a mesma `error.message` do cenário 3, e `error.fields` ausente. O corpo não diz que a conta não existe.
- E: nenhuma linha é inserida em `users`.

### Cenário 5 — E-mail e senha vazios ou ausentes

- Dado: a conta do cenário 1.
- Quando: `POST /v1/auth/login` com `{"email":"","password":""}`.
- Então: **400**. `error.code` é `validation_error`, `error.message` é `Há campos inválidos.`, e `error.fields` lista `email` e `password`, cada um com `message` `Campo obrigatório.`
- E: `POST` com corpo `{}` tem o mesmo status, o mesmo `error.code`, a mesma `error.message` e os mesmos dois campos.
- E: a resposta não é **401**.

### Cenário 6 — E-mail sem formato válido

- Dado: a conta do cenário 1.
- Quando: `POST /v1/auth/login` com `{"email":"sem-arroba","password":"senha-exemplo"}`.
- Então: **400**, `validation_error`, `error.message` `Há campos inválidos.`, e `error.fields` inclui `name` `email` com `message` `E-mail inválido.`
- E: a resposta não é **401** e não há `token`.

### Cenário 7 — Senha vazia com e-mail preenchido

- Dado: a conta do cenário 1.
- Quando: `POST /v1/auth/login` com `{"email":"convidado@exemplo.com","password":""}`.
- Então: **400**, `validation_error`, e `error.fields` inclui `password` com `message` `Campo obrigatório.`
- E: a resposta não é **401**.

### Cenário 8 — Campo que o contrato não lista

- Dado: a conta do cenário 1.
- Quando: `POST /v1/auth/login` com `email`, `password` que confere e um campo `extra`.
- Então: **400**, `error.code` `validation_error`, `error.message` `Há campos inválidos.`
- E: não há `token`. `users` e `registrations` permanecem como estavam.

### Cenário 9 — Tela abre a Home vazia

- Dado: a conta do cenário 1, a pessoa na tela de login, sem token guardado.
- Quando: ela informa `convidado@exemplo.com` e `senha-exemplo` e envia.
- Então: o cliente chama `POST /v1/auth/login`, guarda o `token` do **200** e sai da tela de login para a Home vazia.
- E: a Home com cadastro não é a tela aberta. O `token` guardado é o `token` desse **200**. `has_registration` desse **200** é `false`.

### Cenário 10 — Tela abre a Home com cadastro

- Dado: a conta do cenário 2, a pessoa na tela de login, sem token guardado.
- Quando: ela informa o e-mail e a senha que confere e envia.
- Então: o cliente guarda o `token` do **200** e sai da tela de login para a Home com cadastro.
- E: a Home vazia não é a tela aberta. `has_registration` desse **200** é `true`.

### Cenário 11 — Tela bloqueia e-mail ou senha vazios

- Dado: a pessoa na tela de login, sem token.
- Quando: ela tenta enviar com e-mail vazio, com senha vazia, ou com os dois vazios.
- Então: `POST /v1/auth/login` não é chamado. Ela continua na tela de login, sem token.

### Cenário 12 — Tela indica e-mail inválido

- Dado: a pessoa na tela de login, sem token.
- Quando: ela informa o e-mail `sem-arroba`, informa uma senha e envia.
- Então: ela continua sem token. A tela indica o e-mail inválido com o texto `E-mail inválido.`

### Cenário 13 — Tela não revela se a conta existe

- Dado: a conta do cenário 1 e, em separado, a ausência da conta do cenário 4. A pessoa está na tela de login, sem token.
- Quando: ela envia a senha `outra-senha` para `convidado@exemplo.com` e, noutro envio, `senha-exemplo` para `ausente@exemplo.com`.
- Então: nos dois envios ela permanece na tela de login, sem token. A mensagem mostrada é a mesma, `E-mail ou senha inválidos.`

### Cenário 14 — Sem sessão, a entrada é o login

- Dado: nenhum token guardado no cliente.
- Quando: a pessoa abre o Confere.
- Então: a tela aberta é a de login. A Home vazia e a Home com cadastro não abrem.

### Cenário 15 — Criar conta e esqueci a senha

- Dado: a tela de login e a conta do cenário 1.
- Quando: a pessoa aciona criar conta e aciona esqueci a senha, se esses controles estiverem na tela.
- Então: nenhuma linha nova entra em `users`, `password_hash` da conta existente não muda, nenhum `token` é guardado e a Home não abre.
- E: o cliente não chama rota de criar conta nem rota de recuperar senha.

## Definição de pronto

Os quinze cenários passaram: o `POST /v1/auth/login` no NestJS e a tela de login no Next.js, sobre o schema da v1 já aplicado. Nenhum item de fora de escopo foi implementado.
