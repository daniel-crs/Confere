# Tasks 004 — Implementar a consulta do cadastro salvo

- Spec: specs/004-consulta-cadastro-salvo/spec.md
- Plano: specs/004-consulta-cadastro-salvo/plan.md

A ordem é o GET do cadastro no **200**, o histórico de envios, o download do arquivo, a Home com cadastro, a prova HTTP, a prova de tela e a limpeza. Cada item é uma entrega da seção Ordem do plano. Nenhum item está feito.

## T1

- Id: T1
- Entrega: Completar a leitura do agregado em `GET /v1/registrations/me` (**200** com `RegistrationView` e `email_send_status` derivado), sem mudar o **404** sem cadastro.
- Pronto quando: os Cenários 9 e 10 da spec, que este código cumpre. O **404** sem cadastro permanece o da 003. A leitura não altera `registrations`, filhos, `files` nem `email_sends`. `email_send_status` deriva de `email_sends`: zero linhas → `not_sent` e `last_sent_at` `null`; uma ou mais → `sent` e `last_sent_at` igual ao maior `sent_at`.

Cenário 9 — GET do cadastro com sucesso

> - Dado: a conta com o cadastro de exemplo, sem envio, e o token.
> - Quando: `GET /v1/registrations/me` com `Authorization: Bearer` desse token.
> - Então: **200**. O JSON é o objeto Cadastro: `id` UUID não vazio; `truth_declared_at`, `created_at` e `updated_at` em ISO-8601 com sufixo `Z`; `email_send_status.state` `not_sent` e `email_send_status.last_sent_at` `null`.
> - E: `company`, `address`, `legal_representative` (com `photo` e `download_path` `/v1/files/{id}`), `bank_account` e `documents` (quatro itens na ordem `cnpj_card`, `company_address_proof`, `legal_rep_id`, `bank_proof`) refletem o persistido.
> - E: o corpo não traz senha, `password_hash`, `storage_key` nem id de `company_profiles`, `company_addresses`, `legal_representatives`, `bank_accounts` ou `registration_documents`. Nada é alterado no cadastro nem em `email_sends`.

Cenário 10 — GET do cadastro sem sessão

> - Dado: a conta com o cadastro de exemplo.
> - Quando: `GET /v1/registrations/me` sem `Authorization`, e de novo com `Authorization` inválido.
> - Então: nos dois pedidos, **401**, `error.code` `unauthenticated`, `error.message` `Sessão ausente ou expirada.`, e `error.fields` ausente. Não há **200**.

- Fora deste item: a Ordem 2 (`GET /v1/registrations/me/email-sends`), a Ordem 3 (`GET /v1/files/{id}`), a Ordem 4 (Home com seções), a Ordem 5 (`confere_consulta_prova` e os cenários 4 a 6 e 9 a 13), a Ordem 6 (cenários 1 a 3, 7, 8 e 14 no navegador) e a Ordem 7 (e2e de login e cadastro e `DROP DATABASE`). Mudar o **404** sem cadastro. Alterar o contrato do **201** do `POST`. Gravar lista de envios ou download. Pintar a Home com cadastro. Controles de Atualizar, Editar, Excluir ou Enviar. Login, criação de conta, recuperação de senha, logout e renovação de token. Schema, migration, ORM, `PUT`, `DELETE`, `POST .../email-sends`, wizard. Alterar a spec, o plano, `specs/003-primeiro-cadastro/`, `specs/001-tabelas-v1/`, `specs/002-login-convidado/`, `db/migrations/001-tabelas-v1.sql`, `docs/`, `back-end/src/auth/`, `back-end/src/session/` (mapa, interceptor e guard como a 003 fixou), `back-end/src/postal-code/`, `back-end/src/main.ts`, `back-end/src/app.controller.ts`, `back-end/src/app.service.ts`, `back-end/src/registration/registration.schema.ts`, `back-end/src/registration/registration.multipart.ts`, `back-end/src/registration/registration.writer.ts`, `back-end/src/registration/registration-exists.guard.ts`, `front-end/`, `docker-compose.yml` e `.env.example`.

## T2

- Id: T2
- Entrega: Gravar `GET /v1/registrations/me/email-sends` (**200** com lista ordenada ou `[]`; **404** sem cadastro).
- Pronto quando: os Cenários 4, 11 e 12 da spec, que este código cumpre. Sem cadastro responde o mesmo **404** `Cadastro não encontrado.` Com cadastro responde **200** com `email_sends` ordenado por `sent_at` decrescente; lista vazia é `[]`. Cada item traz `id`, `sent_at` e `recipient`. Esta entrega não cria linhas de envio. No mesmo arranjo do cenário 4, `GET /v1/registrations/me` tem `email_send_status.last_sent_at` do maior `sent_at` (derivação já da Ordem 1).

Cenário 4 — Histórico ordenado do mais recente para o mais antigo

> - Dado: a conta com o cadastro de exemplo e duas linhas em `email_sends`: `sent_at` `2026-11-20T10:00:00Z` e `sent_at` `2026-11-21T15:30:00Z`.
> - Quando: `GET /v1/registrations/me/email-sends` com `Authorization: Bearer` do token dessa conta.
> - Então: **200**. `email_sends` tem dois itens; o primeiro tem `sent_at` `2026-11-21T15:30:00Z` e o segundo `2026-11-20T10:00:00Z`.
> - E: no mesmo arranjo, `GET /v1/registrations/me` tem `email_send_status.last_sent_at` `2026-11-21T15:30:00Z`.

Cenário 11 — GET do histórico sem cadastro

> - Dado: a conta sem linha em `registrations` e o token.
> - Quando: `GET /v1/registrations/me/email-sends` com `Authorization: Bearer` desse token.
> - Então: **404**, `error.code` `not_found`, `error.message` `Cadastro não encontrado.`, e `error.fields` ausente. A resposta não é **200** com `[]`.

Cenário 12 — GET do histórico sem sessão

> - Dado: a conta com o cadastro de exemplo.
> - Quando: `GET /v1/registrations/me/email-sends` sem `Authorization`, e de novo com `Authorization` inválido.
> - Então: nos dois pedidos, **401**, `error.code` `unauthenticated`, `error.message` `Sessão ausente ou expirada.`, e `error.fields` ausente.

- Fora deste item: regravar a serialização do **200** de `GET /v1/registrations/me` da Ordem 1, salvo usar a derivação já gravada. A Ordem 3 (`GET /v1/files/{id}`), a Ordem 4 (Home), a Ordem 5 (prova HTTP), a Ordem 6 (navegador) e a Ordem 7 (e2e e `DROP DATABASE`). Responder **200** `[]` sem linha em `registrations`. Criar linhas em `email_sends`. `POST .../email-sends`. Download de arquivo. Controles de Atualizar, Editar, Excluir ou Enviar. Login, criação de conta, recuperação de senha, logout e renovação de token. Schema, migration, ORM, `PUT`, `DELETE`, wizard. Alterar a spec, o plano, `specs/003-primeiro-cadastro/`, `specs/001-tabelas-v1/`, `specs/002-login-convidado/`, `db/migrations/001-tabelas-v1.sql`, `docs/`, `back-end/src/auth/`, `back-end/src/session/`, `back-end/src/postal-code/`, `back-end/src/main.ts`, `back-end/src/registration/registration.schema.ts`, `back-end/src/registration/registration.multipart.ts`, `back-end/src/registration/registration.writer.ts`, `front-end/`, `docker-compose.yml` e `.env.example`.

## T3

- Id: T3
- Entrega: Gravar `GET /v1/files/{id}` (validação de UUID, dono, binário e o mesmo **404** para ausente ou alheio).
- Pronto quando: os Cenários 5, 6 e 13 da spec, que este código cumpre. A ordem de status é a da spec: sessão **401**; arquivo inexistente ou de outro usuário **404**; `id` inválido **400**.

Cenário 5 — Download do próprio arquivo

> - Dado: a conta com o cadastro de exemplo e o token. O `documents[0].file` é o Cartão CNPJ do exemplo (`id` `11111111-2222-4333-8444-555555555552`, `mime_type` `application/pdf`, `original_filename` `cartao-cnpj.pdf`, `size_bytes` `184320`).
> - Quando: `GET /v1/files/11111111-2222-4333-8444-555555555552` com `Authorization: Bearer` desse token.
> - Então: **200**. `Content-Type` é `application/pdf`. `Content-Disposition` é `attachment; filename="cartao-cnpj.pdf"`. `Content-Length` é `184320`. O corpo são os bytes desse arquivo. O corpo e os cabeçalhos não trazem `storage_key`.

Cenário 6 — Arquivo de outro usuário não é baixado

> - Dado: a conta `convidado@exemplo.com` com o cadastro de exemplo e o token dela. Outra conta tem um arquivo com `id` `aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee` que não pertence a `convidado@exemplo.com`.
> - Quando: `GET /v1/files/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee` com `Authorization: Bearer` do token de `convidado@exemplo.com`.
> - Então: **404**. `error.code` é `not_found`, `error.message` é `Arquivo não encontrado.`, e `error.fields` está ausente. O corpo não é o binário do arquivo.
> - E: o mesmo status, o mesmo `error.code` e a mesma `error.message` ocorrem quando o `id` não existe em `files`.

Cenário 13 — GET do arquivo sem sessão ou com id inválido

> - Dado: a conta com o cadastro de exemplo e o `id` de arquivo `11111111-2222-4333-8444-555555555552` pertencente a ela.
> - Quando: `GET /v1/files/11111111-2222-4333-8444-555555555552` sem `Authorization`, e de novo com `Authorization` inválido.
> - Então: nos dois pedidos, **401**, `error.code` `unauthenticated`, `error.message` `Sessão ausente ou expirada.`, e `error.fields` ausente. O binário não é devolvido.
> - E: `GET /v1/files/nao-e-uuid` com `Authorization: Bearer` do token dessa conta responde **400**, `error.code` `validation_error`, `error.message` `Há campos inválidos.` O binário não é devolvido.

- Fora deste item: regravar `GET /v1/registrations/me` ou `.../email-sends` das Ordens 1 e 2, salvo usar o guard e o filtro já gravados. A Ordem 4 (Home), a Ordem 5 (prova HTTP), a Ordem 6 (navegador) e a Ordem 7 (e2e e `DROP DATABASE`). Servir qualquer `files.id` autenticado sem checagem de dono. Distinguir **404** de arquivo alheio e inexistente. Incluir `storage_key` no corpo ou nos cabeçalhos. Controles de Atualizar, Editar, Excluir ou Enviar. Login, criação de conta, recuperação de senha, logout e renovação de token. Schema, migration, ORM, `PUT`, `DELETE`, `POST .../email-sends`, wizard. Alterar a spec, o plano, `specs/003-primeiro-cadastro/`, `specs/001-tabelas-v1/`, `specs/002-login-convidado/`, `db/migrations/001-tabelas-v1.sql`, `docs/`, `back-end/src/auth/`, `back-end/src/session/`, `back-end/src/postal-code/`, `back-end/src/main.ts`, `back-end/src/registration/registration.schema.ts`, `back-end/src/registration/registration.multipart.ts`, `back-end/src/registration/registration.writer.ts`, `front-end/`, `docker-compose.yml` e `.env.example`.

## T4

- Id: T4
- Entrega: Substituir o stub `RegisteredHome` por seções, status, histórico explícito vazio e download via `download_path`.
- Pronto quando: os Cenários 1 a 3, 7, 8 e 14 da spec, que esta tela cumpre. Com `has_registration` `true`, a Home chama `GET /v1/registrations/me` e `GET /v1/registrations/me/email-sends` com o Bearer. Sem envio: “Cadastro ainda não enviado” e “Nenhum envio realizado.” Com envio: o status reflete `sent` e o instante `last_sent_at`; o histórico lista os itens. **401** abre o login. Com `has_registration` `false`, a Home vazia permanece a da 003. Controles de Atualizar, Editar, Excluir e Enviar não entram.

Cenário 1 — Home com cadastro mostra as seções salvas

> - Dado: a conta com o cadastro de exemplo gravado, sem envio, e o token dessa conta.
> - Quando: a pessoa autenticada abre a Home.
> - Então: a tela é a Home com cadastro. Aparecem as seções empresa, endereço, representante, banco e documentos com os dados da última confirmação (razão `Padaria Exemplo Ltda`, CNPJ `11222333000181`, endereço na Avenida Paulista, representante `Maria Souza`, banco `Banco do Brasil`, quatro documentos).
> - E: a Home vazia, a checklist e **Iniciar cadastro** não são a tela aberta. O cliente chama `GET /v1/registrations/me` com `Authorization: Bearer` e recebe **200**.

Cenário 2 — Status ainda não enviado e histórico vazio explícito

> - Dado: a Home do cenário 1 (cadastro gravado, sem linhas em `email_sends`).
> - Quando: a Home com cadastro está aberta.
> - Então: o status de envio mostra “Cadastro ainda não enviado”.
> - E: o histórico aparece de forma explícita com “Nenhum envio realizado.”
> - E: o cliente chama `GET /v1/registrations/me/email-sends` com `Authorization: Bearer` e a resposta é **200** com `email_sends` igual a `[]`.

Cenário 3 — Status e histórico com envio registrado

> - Dado: a conta com o cadastro de exemplo e uma linha em `email_sends` com `sent_at` `2026-11-21T15:30:00Z` e `recipient` `equipe@zello.example`.
> - Quando: a pessoa autenticada abre a Home.
> - Então: `GET /v1/registrations/me` responde **200** com `email_send_status.state` `sent` e `email_send_status.last_sent_at` `2026-11-21T15:30:00Z`. A Home indica o status de envio com esse instante.
> - E: `GET /v1/registrations/me/email-sends` responde **200** com um item em `email_sends`: `sent_at` `2026-11-21T15:30:00Z`, `recipient` `equipe@zello.example`, `id` UUID não vazio. A Home lista esse envio. “Nenhum envio realizado.” não é o estado mostrado.

Cenário 7 — Sem cadastro, a Home continua vazia

> - Dado: a conta sem linha em `registrations` e o token dessa conta.
> - Quando: a pessoa autenticada abre a Home.
> - Então: a tela é a Home vazia (“Você ainda não tem um cadastro salvo”). A Home com seções, status de envio e histórico não é a tela aberta.
> - E: `GET /v1/registrations/me` responde **404**, `error.code` `not_found`, `error.message` `Cadastro não encontrado.`

Cenário 8 — Sem sessão, o cadastro salvo não aparece

> - Dado: a conta com o cadastro de exemplo e nenhum token guardado.
> - Quando: a pessoa abre o Confere e tenta chegar à Home com cadastro.
> - Então: a tela aberta é a de login. A Home com cadastro não abre.

Cenário 14 — Sessão perdida na Home com cadastro

> - Dado: a pessoa na Home com cadastro do cenário 1. O token passa a ser tratado como sessão ausente.
> - Quando: ela segue na Home (nova leitura do cadastro, do histórico ou de um arquivo).
> - Então: a tela aberta é a de login. O cadastro salvo deixa de ser exibido.

- Fora deste item: regravar as rotas Nest das Ordens 1 a 3, salvo chamar as rotas já gravadas. A Ordem 5 (prova HTTP), a Ordem 6 (subir as portas e executar os cenários de tela) e a Ordem 7 (e2e e `DROP DATABASE`). Tratar **404** de `GET /v1/registrations/me` como logout na Home com `has_registration` `true`. Manter só o marcador da 003 sem chamar o GET. Pintar botões de Atualizar, Editar, Excluir ou Enviar. Mudar o contrato da chave `confere.login`. Login, criação de conta, recuperação de senha, logout e renovação de token. Schema, migration, ORM, `PUT`, `DELETE`, `POST .../email-sends`, wizard. Alterar a spec, o plano, `specs/003-primeiro-cadastro/`, `specs/001-tabelas-v1/`, `specs/002-login-convidado/`, `db/migrations/001-tabelas-v1.sql`, `docs/`, `back-end/` (salvo o necessário para o helper de Bearer já existente), `front-end/app/page.tsx`, `front-end/app/login-form.tsx`, `front-end/app/cadastro/`, `front-end/app/layout.tsx`, `front-end/next.config.ts`, `docker-compose.yml` e `.env.example`.

## T5

- Id: T5
- Entrega: Criar `confere_consulta_prova` vazio, aplicar `db/migrations/001-tabelas-v1.sql` e executar os cenários HTTP 4 a 6 e 9 a 13 no Supertest.
- Pronto quando: a Ordem 5 e a Prova do plano. O serviço `postgres` do compose está no ar, imagem `postgres:18`, e `SHOW server_version_num` é maior ou igual a `130000`. O banco `confere_consulta_prova` existe, foi criado vazio, e recebeu `db/migrations/001-tabelas-v1.sql` uma vez. `DATABASE_URL` da prova aponta para esse banco. Os bancos `confere`, `confere_login_prova` e `confere_cadastro_prova` não entram. Os Cenários 4 a 6 e 9 a 13 da spec, executados. A prova é Vitest e Supertest em `back-end/test/registration.e2e-spec.ts` ou `back-end/test/registration-consulta.e2e-spec.ts`, com `app.init()` e sem porta. A forma de execução é a da seção Prova do plano; o critério de passou é o texto abaixo. Linhas de `email_sends` entram por `INSERT` no Dado; esta entrega não tem `POST` de envio.

Cenário 4 — Histórico ordenado do mais recente para o mais antigo

> - Dado: a conta com o cadastro de exemplo e duas linhas em `email_sends`: `sent_at` `2026-11-20T10:00:00Z` e `sent_at` `2026-11-21T15:30:00Z`.
> - Quando: `GET /v1/registrations/me/email-sends` com `Authorization: Bearer` do token dessa conta.
> - Então: **200**. `email_sends` tem dois itens; o primeiro tem `sent_at` `2026-11-21T15:30:00Z` e o segundo `2026-11-20T10:00:00Z`.
> - E: no mesmo arranjo, `GET /v1/registrations/me` tem `email_send_status.last_sent_at` `2026-11-21T15:30:00Z`.

Cenário 5 — Download do próprio arquivo

> - Dado: a conta com o cadastro de exemplo e o token. O `documents[0].file` é o Cartão CNPJ do exemplo (`id` `11111111-2222-4333-8444-555555555552`, `mime_type` `application/pdf`, `original_filename` `cartao-cnpj.pdf`, `size_bytes` `184320`).
> - Quando: `GET /v1/files/11111111-2222-4333-8444-555555555552` com `Authorization: Bearer` desse token.
> - Então: **200**. `Content-Type` é `application/pdf`. `Content-Disposition` é `attachment; filename="cartao-cnpj.pdf"`. `Content-Length` é `184320`. O corpo são os bytes desse arquivo. O corpo e os cabeçalhos não trazem `storage_key`.

Cenário 6 — Arquivo de outro usuário não é baixado

> - Dado: a conta `convidado@exemplo.com` com o cadastro de exemplo e o token dela. Outra conta tem um arquivo com `id` `aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee` que não pertence a `convidado@exemplo.com`.
> - Quando: `GET /v1/files/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee` com `Authorization: Bearer` do token de `convidado@exemplo.com`.
> - Então: **404**. `error.code` é `not_found`, `error.message` é `Arquivo não encontrado.`, e `error.fields` está ausente. O corpo não é o binário do arquivo.
> - E: o mesmo status, o mesmo `error.code` e a mesma `error.message` ocorrem quando o `id` não existe em `files`.

Cenário 9 — GET do cadastro com sucesso

> - Dado: a conta com o cadastro de exemplo, sem envio, e o token.
> - Quando: `GET /v1/registrations/me` com `Authorization: Bearer` desse token.
> - Então: **200**. O JSON é o objeto Cadastro: `id` UUID não vazio; `truth_declared_at`, `created_at` e `updated_at` em ISO-8601 com sufixo `Z`; `email_send_status.state` `not_sent` e `email_send_status.last_sent_at` `null`.
> - E: `company`, `address`, `legal_representative` (com `photo` e `download_path` `/v1/files/{id}`), `bank_account` e `documents` (quatro itens na ordem `cnpj_card`, `company_address_proof`, `legal_rep_id`, `bank_proof`) refletem o persistido.
> - E: o corpo não traz senha, `password_hash`, `storage_key` nem id de `company_profiles`, `company_addresses`, `legal_representatives`, `bank_accounts` ou `registration_documents`. Nada é alterado no cadastro nem em `email_sends`.

Cenário 10 — GET do cadastro sem sessão

> - Dado: a conta com o cadastro de exemplo.
> - Quando: `GET /v1/registrations/me` sem `Authorization`, e de novo com `Authorization` inválido.
> - Então: nos dois pedidos, **401**, `error.code` `unauthenticated`, `error.message` `Sessão ausente ou expirada.`, e `error.fields` ausente. Não há **200**.

Cenário 11 — GET do histórico sem cadastro

> - Dado: a conta sem linha em `registrations` e o token.
> - Quando: `GET /v1/registrations/me/email-sends` com `Authorization: Bearer` desse token.
> - Então: **404**, `error.code` `not_found`, `error.message` `Cadastro não encontrado.`, e `error.fields` ausente. A resposta não é **200** com `[]`.

Cenário 12 — GET do histórico sem sessão

> - Dado: a conta com o cadastro de exemplo.
> - Quando: `GET /v1/registrations/me/email-sends` sem `Authorization`, e de novo com `Authorization` inválido.
> - Então: nos dois pedidos, **401**, `error.code` `unauthenticated`, `error.message` `Sessão ausente ou expirada.`, e `error.fields` ausente.

Cenário 13 — GET do arquivo sem sessão ou com id inválido

> - Dado: a conta com o cadastro de exemplo e o `id` de arquivo `11111111-2222-4333-8444-555555555552` pertencente a ela.
> - Quando: `GET /v1/files/11111111-2222-4333-8444-555555555552` sem `Authorization`, e de novo com `Authorization` inválido.
> - Então: nos dois pedidos, **401**, `error.code` `unauthenticated`, `error.message` `Sessão ausente ou expirada.`, e `error.fields` ausente. O binário não é devolvido.
> - E: `GET /v1/files/nao-e-uuid` com `Authorization: Bearer` do token dessa conta responde **400**, `error.code` `validation_error`, `error.message` `Há campos inválidos.` O binário não é devolvido.

- Fora deste item: reescrever as rotas Nest ou a Home para afrouxar o contrato. A Ordem 6 (cenários de tela no navegador) e a Ordem 7 (`DROP DATABASE` e os e2e de regressão, salvo o banco desta prova já existir). Editar `db/migrations/001-tabelas-v1.sql`. Usar o banco `confere`, `confere_login_prova` ou `confere_cadastro_prova`. Subir Nest na porta 3000 ou Next na porta 3001. Login, criação de conta, recuperação de senha, logout e renovação de token. Schema novo, migration nova, ORM, `PUT`, `DELETE`, `POST .../email-sends`, controles de Atualizar / Editar / Excluir / Enviar. Alterar a spec, o plano, `specs/003-primeiro-cadastro/`, `specs/001-tabelas-v1/`, `specs/002-login-convidado/`, `docs/`, `back-end/src/auth/`, `back-end/src/main.ts`, `back-end/test/auth-login.e2e-spec.ts`, `front-end/app/page.tsx`, `front-end/app/login-form.tsx`, `front-end/app/cadastro/`, `front-end/app/layout.tsx`, `front-end/next.config.ts`, `docker-compose.yml` e `.env.example`. Se um cenário falha, o chat para e relata.

## T6

- Id: T6
- Entrega: Subir esse Nest na porta 3000 e o Next na porta 3001, e executar os cenários de tela 1 a 3, 7, 8 e 14 no navegador.
- Pronto quando: os Cenários 1 a 3, 7, 8 e 14 da spec, executados. A forma de execução é a da seção Prova do plano; o critério de passou é o texto abaixo. O Nest escuta na porta 3000 e o Next na porta 3001. O navegador usa `http://localhost:3001`. A prova de tela dos cenários 1 a 3 e 7, 8 e 14 não exige baixar o binário no navegador.

Cenário 1 — Home com cadastro mostra as seções salvas

> - Dado: a conta com o cadastro de exemplo gravado, sem envio, e o token dessa conta.
> - Quando: a pessoa autenticada abre a Home.
> - Então: a tela é a Home com cadastro. Aparecem as seções empresa, endereço, representante, banco e documentos com os dados da última confirmação (razão `Padaria Exemplo Ltda`, CNPJ `11222333000181`, endereço na Avenida Paulista, representante `Maria Souza`, banco `Banco do Brasil`, quatro documentos).
> - E: a Home vazia, a checklist e **Iniciar cadastro** não são a tela aberta. O cliente chama `GET /v1/registrations/me` com `Authorization: Bearer` e recebe **200**.

Cenário 2 — Status ainda não enviado e histórico vazio explícito

> - Dado: a Home do cenário 1 (cadastro gravado, sem linhas em `email_sends`).
> - Quando: a Home com cadastro está aberta.
> - Então: o status de envio mostra “Cadastro ainda não enviado”.
> - E: o histórico aparece de forma explícita com “Nenhum envio realizado.”
> - E: o cliente chama `GET /v1/registrations/me/email-sends` com `Authorization: Bearer` e a resposta é **200** com `email_sends` igual a `[]`.

Cenário 3 — Status e histórico com envio registrado

> - Dado: a conta com o cadastro de exemplo e uma linha em `email_sends` com `sent_at` `2026-11-21T15:30:00Z` e `recipient` `equipe@zello.example`.
> - Quando: a pessoa autenticada abre a Home.
> - Então: `GET /v1/registrations/me` responde **200** com `email_send_status.state` `sent` e `email_send_status.last_sent_at` `2026-11-21T15:30:00Z`. A Home indica o status de envio com esse instante.
> - E: `GET /v1/registrations/me/email-sends` responde **200** com um item em `email_sends`: `sent_at` `2026-11-21T15:30:00Z`, `recipient` `equipe@zello.example`, `id` UUID não vazio. A Home lista esse envio. “Nenhum envio realizado.” não é o estado mostrado.

Cenário 7 — Sem cadastro, a Home continua vazia

> - Dado: a conta sem linha em `registrations` e o token dessa conta.
> - Quando: a pessoa autenticada abre a Home.
> - Então: a tela é a Home vazia (“Você ainda não tem um cadastro salvo”). A Home com seções, status de envio e histórico não é a tela aberta.
> - E: `GET /v1/registrations/me` responde **404**, `error.code` `not_found`, `error.message` `Cadastro não encontrado.`

Cenário 8 — Sem sessão, o cadastro salvo não aparece

> - Dado: a conta com o cadastro de exemplo e nenhum token guardado.
> - Quando: a pessoa abre o Confere e tenta chegar à Home com cadastro.
> - Então: a tela aberta é a de login. A Home com cadastro não abre.

Cenário 14 — Sessão perdida na Home com cadastro

> - Dado: a pessoa na Home com cadastro do cenário 1. O token passa a ser tratado como sessão ausente.
> - Quando: ela segue na Home (nova leitura do cadastro, do histórico ou de um arquivo).
> - Então: a tela aberta é a de login. O cadastro salvo deixa de ser exibido.

- Fora deste item: os cenários 4 a 6 e 9 a 13 no Supertest e reescrever a Home ou as rotas para afrouxar o contrato. A Ordem 7 (e2e de login e cadastro e `DROP DATABASE`). Nest e Next os dois na porta 3000. Exigir download do binário no navegador. Controles de Atualizar, Editar, Excluir ou Enviar. Login, criação de conta, recuperação de senha, logout e renovação de token. Schema, migration, ORM, `PUT`, `DELETE`, `POST .../email-sends`, wizard. Alterar a spec, o plano, `specs/003-primeiro-cadastro/`, `specs/001-tabelas-v1/`, `specs/002-login-convidado/`, `db/migrations/001-tabelas-v1.sql`, `docs/`, `back-end/src/auth/`, `back-end/src/main.ts`, `back-end/test/auth-login.e2e-spec.ts`, `front-end/app/page.tsx`, `front-end/app/login-form.tsx`, `front-end/app/cadastro/`, `front-end/app/layout.tsx`, `docker-compose.yml` e `.env.example`. Se um cenário falha, o chat para e relata.

## T7

- Id: T7
- Entrega: Rodar de novo o e2e já existente de login e o de cadastro da 003 que esta entrega não deve quebrar, e apagar `confere_consulta_prova`.
- Pronto quando: a Ordem 7 e o fecho da Prova do plano. O e2e já existente de login em `back-end/test/auth-login.e2e-spec.ts` e o de cadastro da 003 em `back-end/test/registration.e2e-spec.ts` rodaram de novo, sem edição desses arquivos para afrouxar contrato. `confere_consulta_prova` foi apagado com `DROP DATABASE`, depois de as sessões nesse banco terem fechado.
- Fora deste item: os cenários 1 a 14. Corrigir as rotas Nest, a Home, o login ou o cadastro da 003. Editar `back-end/test/auth-login.e2e-spec.ts`, a spec, o plano ou `db/migrations/001-tabelas-v1.sql` para passar. Login novo, criação de conta, recuperação de senha, logout e renovação de token. Schema, migration, ORM, `PUT`, `DELETE`, `POST .../email-sends`, controles de Atualizar / Editar / Excluir / Enviar. Alterar `specs/003-primeiro-cadastro/`, `specs/001-tabelas-v1/`, `specs/002-login-convidado/`, `docs/`, `back-end/src/main.ts`, `docker-compose.yml` e `.env.example`. Se o e2e falha, o chat para e relata.

## Verificação final

Chat separado. Executa os quatorze cenários da spec e não corrige nada nesse turno.

Pronto quando, definição de pronto da spec, copiada:

> Os quatorze cenários passaram: a Home com cadastro no Next.js e `GET /v1/registrations/me` (**200**), `GET /v1/files/{id}` e `GET /v1/registrations/me/email-sends` no NestJS. Nenhum item de fora de escopo foi implementado.

Esse turno não corrige código, spec, plano nem documentos.
