# Tasks 006 — Implementar o envio do cadastro por e-mail

- Spec: specs/006-envio-cadastro-email/spec.md
- Plano: specs/006-envio-cadastro-email/plan.md

A ordem é o sender e o ramo do filtro, o `INSERT` com `sendOwn`, o `POST` no controller, **Enviar por e-mail** na Home, a prova HTTP, a prova de tela e a limpeza. Cada item é uma entrega da seção Ordem do plano. Nenhum item está feito.

## T1

- Id: T1
- Entrega: Gravar o sender (`CONFERE_EMAIL_RECIPIENT` e `CONFERE_EMAIL_SENDER=fail`) e o ramo `email_send_failed` no filtro.
- Pronto quando: a parte do Cenário 3 que este código prepara — `CONFERE_EMAIL_SENDER=fail` seleciona a falha antes do `INSERT`, e o filtro responde o envelope abaixo — e a parte dos Cenários 1 e 6 em que `recipient` é `CONFERE_EMAIL_RECIPIENT` lido no processo no momento do envio. Recipient ausente ou vazio é envio que não conclui. `.env.example` publica o nome `CONFERE_EMAIL_RECIPIENT` sem fixar o endereço. A prova unitária do ramo fica em `back-end/src/http/contract-exception.filter.spec.ts`. Transporte, assunto e corpo do e-mail não entram: o sender padrão não abre SMTP.

Cenário 1 — Sucesso grava a linha e não altera o cadastro (parte `recipient`)

> - Então: a pessoa permanece na Home. O cliente chama `POST /v1/registrations/me/email-sends` com `Authorization: Bearer` e sem corpo. A resposta é **201**, com `id` UUID não vazio, `sent_at` em ISO-8601 com sufixo `Z` e `recipient` string não vazia (o destinatário configurado da Zello neste envio).

Cenário 3 — Falha de envio não grava linha (parte do envelope)

> - Então: `POST /v1/registrations/me/email-sends` sem corpo responde **500**, `error.code` `email_send_failed`, `error.message` `Não foi possível enviar o cadastro.`, e `error.fields` ausente. Não há **201**.

Cenário 6 — Corpo JSON ignorado não muda o efeito (parte `recipient`)

> - Então: a resposta não é **400**. É **201**, com `id` UUID não vazio, `sent_at` em ISO-8601 com sufixo `Z` e `recipient`. Esse `recipient` é o destinatário configurado no servidor para este envio e não é `nao-e-o-destinatario@exemplo.com`. O **201** não traz outros campos.

- Fora deste item: a Ordem 2 (`INSERT` e `sendOwn`), a Ordem 3 (rota no controller), a Ordem 4 (Home), a Ordem 5 (prova HTTP), a Ordem 6 (navegador) e a Ordem 7 (e2e anteriores e `DROP DATABASE`). Inserir em `email_sends`. Expor `POST /v1/registrations/me/email-sends`. Ler `body.recipient`. Abrir SMTP. Alterar a spec, o plano, `specs/005-edicao-cadastro/`, `specs/004-consulta-cadastro-salvo/`, `specs/003-primeiro-cadastro/`, `specs/001-tabelas-v1/`, `specs/002-login-convidado/`, `db/migrations/001-tabelas-v1.sql`, `docs/`, `back-end/src/auth/`, `back-end/src/session/`, `back-end/src/postal-code/`, `back-end/src/main.ts`, `back-end/src/app.controller.ts`, `back-end/src/app.service.ts`, `back-end/src/app.module.ts`, `back-end/src/registration/registration.schema.ts`, `back-end/src/registration/registration.multipart.ts`, `back-end/src/registration/registration.writer.ts`, `back-end/src/registration/registration-exists.guard.ts`, `back-end/src/registration/registration-requires.guard.ts`, `back-end/src/registration/file-store.ts`, `back-end/src/files/`, `front-end/` e `docker-compose.yml`.

## T2

- Id: T2
- Entrega: Gravar o `INSERT` em `email_sends` e `sendOwn`, com insert só depois do sender resolver e sem alterar o cadastro.
- Pronto quando: os Cenários 1, 2, 3 e 6 da spec, no que diz respeito à persistência que este código cumpre. `sendOwn` lê o agregado já salvo, chama o sender e só então insere. A linha nova tem `id`, `registration_id`, `sent_at`, `recipient` e `created_at` iguais ao instante do sucesso. Reenvio acrescenta outra linha e não apaga as anteriores. Se o sender não conclui, não há `INSERT` e o cadastro permanece. **404** se a leitura não achar cadastro.

Cenário 1 — Sucesso grava a linha e não altera o cadastro (parte persistência)

> - E: existe uma linha nova em `email_sends` desse cadastro com o mesmo `id`, `sent_at` e `recipient`.
> - E: `GET /v1/registrations/me` continua **200** com o cadastro de exemplo: mesmos textos, mesmos cinco `files.id`, mesmos `created_at`, `updated_at` e `truth_declared_at`. `email_send_status.state` é `sent` e `email_send_status.last_sent_at` é o `sent_at` do **201**.

Cenário 2 — Reenvio acumula e o mais recente vem primeiro (parte persistência)

> - Então: `POST /v1/registrations/me/email-sends` sem corpo responde **201**. O `id` é diferente do da linha já existente. O `sent_at` do **201** é posterior a `2026-11-21T15:30:00Z`.
> - E: `GET /v1/registrations/me/email-sends` responde **200** com dois itens. O primeiro é o do **201** (`id`, `sent_at`, `recipient`). O segundo conserva `sent_at` `2026-11-21T15:30:00Z` e `recipient` `equipe@zello.example`.
> - E: `GET /v1/registrations/me` mantém o cadastro de exemplo nos textos, arquivos, `created_at`, `updated_at` e `truth_declared_at`. `email_send_status.last_sent_at` é o `sent_at` do **201**.

Cenário 3 — Falha de envio não grava linha (parte persistência)

> - E: não nasce linha em `email_sends`. `GET /v1/registrations/me/email-sends` continua **200** com `email_sends` igual a `[]`.
> - E: `GET /v1/registrations/me` continua **200** com o cadastro de exemplo, `email_send_status.state` `not_sent` e `last_sent_at` `null`. `updated_at` e `truth_declared_at` não avançam para este pedido.

Cenário 6 — Corpo JSON ignorado não muda o efeito (parte persistência)

> - E: nasce uma linha em `email_sends` com o mesmo `id`, `sent_at` e `recipient` do **201**. O cadastro de exemplo permanece nos textos, arquivos, `created_at`, `updated_at` e `truth_declared_at`. `company.legal_name` continua `Padaria Exemplo Ltda`.

- Fora deste item: a Ordem 1 (regravar o sender ou o filtro além do já entregue), a Ordem 3 (expor a rota se ainda não acoplada), a Ordem 4 (Home), a Ordem 5 (montar `confere_envio_prova` e a suíte e2e), a Ordem 6 e a Ordem 7. Inserir antes do sender resolver. Apagar ou substituir linhas antigas de `email_sends`. Atualizar textos, arquivos, `updated_at` ou `truth_declared_at`. Ler `recipient` do JSON. Migration, ORM. Alterar a spec, o plano, `specs/005-edicao-cadastro/`, `specs/004-consulta-cadastro-salvo/`, `specs/003-primeiro-cadastro/`, `db/migrations/001-tabelas-v1.sql`, `docs/`, `front-end/`, `docker-compose.yml` e `.env.example`.

## T3

- Id: T3
- Entrega: Expor `POST /v1/registrations/me/email-sends` no controller, sem corpo, na ordem **401** → **404** → **500** / **201**.
- Pronto quando: a parte HTTP dos Cenários 1, 2, 3, 4, 5 e 6 da spec, que este endpoint cumpre. A rota fica no controller de cadastro, atrás de `SessionGuard` e `RegistrationRequiresGuard`, sem `@Body` e sem multipart. JSON junto não produz **400**. **201** só com `id`, `sent_at` e `recipient`. Sem sessão, **401** antes do cadastro. Sem cadastro, **404** antes de tratar o corpo. `RegistrationExistsGuard` não entra nesta rota.

Cenário 1 — Sucesso grava a linha e não altera o cadastro (parte HTTP)

> - Quando: a pessoa toca em **Enviar por e-mail**.
> - Então: a pessoa permanece na Home. O cliente chama `POST /v1/registrations/me/email-sends` com `Authorization: Bearer` e sem corpo. A resposta é **201**, com `id` UUID não vazio, `sent_at` em ISO-8601 com sufixo `Z` e `recipient` string não vazia (o destinatário configurado da Zello neste envio).
> - E: existe uma linha nova em `email_sends` desse cadastro com o mesmo `id`, `sent_at` e `recipient`.
> - E: `GET /v1/registrations/me` continua **200** com o cadastro de exemplo: mesmos textos, mesmos cinco `files.id`, mesmos `created_at`, `updated_at` e `truth_declared_at`. `email_send_status.state` é `sent` e `email_send_status.last_sent_at` é o `sent_at` do **201**.

Cenário 2 — Reenvio acumula e o mais recente vem primeiro (parte HTTP)

> - Quando: a pessoa toca em **Enviar por e-mail** outra vez.
> - Então: `POST /v1/registrations/me/email-sends` sem corpo responde **201**. O `id` é diferente do da linha já existente. O `sent_at` do **201** é posterior a `2026-11-21T15:30:00Z`.
> - E: `GET /v1/registrations/me/email-sends` responde **200** com dois itens. O primeiro é o do **201** (`id`, `sent_at`, `recipient`). O segundo conserva `sent_at` `2026-11-21T15:30:00Z` e `recipient` `equipe@zello.example`.
> - E: `GET /v1/registrations/me` mantém o cadastro de exemplo nos textos, arquivos, `created_at`, `updated_at` e `truth_declared_at`. `email_send_status.last_sent_at` é o `sent_at` do **201**.

Cenário 3 — Falha de envio não grava linha (parte HTTP)

> - Dado: a conta com o cadastro de exemplo, sem envio, e o token. Na Home com cadastro. O envio do e-mail não se conclui.
> - Quando: a pessoa toca em **Enviar por e-mail**.
> - Então: `POST /v1/registrations/me/email-sends` sem corpo responde **500**, `error.code` `email_send_failed`, `error.message` `Não foi possível enviar o cadastro.`, e `error.fields` ausente. Não há **201**.
> - E: não nasce linha em `email_sends`. `GET /v1/registrations/me/email-sends` continua **200** com `email_sends` igual a `[]`.
> - E: `GET /v1/registrations/me` continua **200** com o cadastro de exemplo, `email_send_status.state` `not_sent` e `last_sent_at` `null`. `updated_at` e `truth_declared_at` não avançam para este pedido.

Cenário 4 — Sem cadastro não há envio (parte HTTP)

> - Dado: a conta sem linha em `registrations` e o token dessa conta.
> - Quando: a pessoa autenticada abre a Home; e, em pedido separado, `POST /v1/registrations/me/email-sends` com `Authorization: Bearer` e sem corpo.
> - E: o pedido responde **404**, `error.code` `not_found`, `error.message` `Cadastro não encontrado.`, e `error.fields` ausente. Não há **201**. Não nasce linha em `email_sends`.

Cenário 5 — Sem sessão não envia e a pessoa volta ao login (parte HTTP)

> - Dado: a conta com o cadastro de exemplo, sem envio, e nenhum token guardado.
> - Quando: a pessoa abre o Confere e tenta chegar à Home para acionar **Enviar por e-mail**; e, em pedidos separados, `POST /v1/registrations/me/email-sends` sem `Authorization` e de novo com `Authorization` inválido.
> - E: nos dois pedidos, **401**, `error.code` `unauthenticated`, `error.message` `Sessão ausente ou expirada.`, e `error.fields` ausente. Não há **201**.
> - E: o cadastro de exemplo permanece. Não nasce linha em `email_sends`.

Cenário 6 — Corpo JSON ignorado não muda o efeito

> - Dado: a conta com o cadastro de exemplo, sem envio, e o token.
> - Quando: `POST /v1/registrations/me/email-sends` com `Authorization: Bearer` e corpo JSON `{"recipient":"nao-e-o-destinatario@exemplo.com"}`.
> - Então: a resposta não é **400**. É **201**, com `id` UUID não vazio, `sent_at` em ISO-8601 com sufixo `Z` e `recipient`. Esse `recipient` é o destinatário configurado no servidor para este envio e não é `nao-e-o-destinatario@exemplo.com`. O **201** não traz outros campos.
> - E: nasce uma linha em `email_sends` com o mesmo `id`, `sent_at` e `recipient` do **201**. O cadastro de exemplo permanece nos textos, arquivos, `created_at`, `updated_at` e `truth_declared_at`. `company.legal_name` continua `Padaria Exemplo Ltda`.

- Fora deste item: a Ordem 4 (Home), a Ordem 5 (criar banco de prova e suíte e2e se ainda não existir arquivo de teste), a Ordem 6 e a Ordem 7. Declarar `@Body` ou schema de corpo. Usar `RegistrationExistsGuard` nesta rota. Reimplementar os `GET`. Alterar a spec, o plano, `specs/005-edicao-cadastro/`, `specs/004-consulta-cadastro-salvo/`, `specs/003-primeiro-cadastro/`, `db/migrations/001-tabelas-v1.sql`, `docs/`, `front-end/`, `docker-compose.yml` e `.env.example`.

## T4

- Id: T4
- Entrega: Acrescentar **Enviar por e-mail** na Home com cadastro, reler os dois GETs no **201** e mostrar a frase de falha no **500**, sem botão na Home vazia.
- Pronto quando: a parte de tela dos Cenários 1, 2, 3, 4 e 5 da spec, que este código de tela cumpre. O botão existe só em `RegisteredHome`. O clique permanece na Home, não abre `/cadastro` e não altera os dados das seções no estado já carregado. O pedido é `POST /v1/registrations/me/email-sends` com `Authorization: Bearer` e sem corpo. No **201**, a mesma `loadRegisteredHome` preenche de novo cadastro e histórico. No **500**, o estado anterior permanece e a interface mostra `Não foi possível enviar o cadastro.` **401** nesse `POST` usa o mesmo `onUnauthenticated` que já abre o login. O Cenário 6 não tem parte de tela.

Cenário 1 — Sucesso grava a linha e não altera o cadastro (parte tela)

> - Dado: a conta com o cadastro de exemplo, sem envio, e o token. Na Home com cadastro.
> - Quando: a pessoa toca em **Enviar por e-mail**.
> - Então: a pessoa permanece na Home. O cliente chama `POST /v1/registrations/me/email-sends` com `Authorization: Bearer` e sem corpo. A resposta é **201**, com `id` UUID não vazio, `sent_at` em ISO-8601 com sufixo `Z` e `recipient` string não vazia (o destinatário configurado da Zello neste envio).
> - E: a Home relê `GET /v1/registrations/me` e `GET /v1/registrations/me/email-sends`. As seções continuam as do cadastro de exemplo. O status deixa de ser “Cadastro ainda não enviado” e reflete esse `last_sent_at`. O histórico lista esse envio. “Nenhum envio realizado.” não é o estado mostrado.

Cenário 2 — Reenvio acumula e o mais recente vem primeiro (parte tela)

> - Dado: a conta com o cadastro de exemplo, com envio, e o token. Na Home com cadastro.
> - Quando: a pessoa toca em **Enviar por e-mail** outra vez.
> - E: a pessoa permanece na Home. As seções não mudam. O histórico mostra os dois envios, o do **201** primeiro.

Cenário 3 — Falha de envio não grava linha (parte tela)

> - Dado: a conta com o cadastro de exemplo, sem envio, e o token. Na Home com cadastro. O envio do e-mail não se conclui.
> - Quando: a pessoa toca em **Enviar por e-mail**.
> - E: a pessoa permanece na Home. As seções não mudam. O status continua “Cadastro ainda não enviado”, o histórico continua “Nenhum envio realizado.” e a interface mostra `Não foi possível enviar o cadastro.`

Cenário 4 — Sem cadastro não há envio (parte tela)

> - Dado: a conta sem linha em `registrations` e o token dessa conta.
> - Quando: a pessoa autenticada abre a Home; e, em pedido separado, `POST /v1/registrations/me/email-sends` com `Authorization: Bearer` e sem corpo.
> - Então: a tela é a Home vazia (“Você ainda não tem um cadastro salvo”). **Enviar por e-mail** não está nessa tela. Nenhum `POST` parte dela.

Cenário 5 — Sem sessão não envia e a pessoa volta ao login (parte tela)

> - Dado: a conta com o cadastro de exemplo, sem envio, e nenhum token guardado.
> - Quando: a pessoa abre o Confere e tenta chegar à Home para acionar **Enviar por e-mail**; e, em pedidos separados, `POST /v1/registrations/me/email-sends` sem `Authorization` e de novo com `Authorization` inválido.
> - Então: a tela aberta é a de login. Nenhum `POST` parte da tela.

- Fora deste item: a Ordem 5 (prova HTTP), a Ordem 6 (executar a suíte de navegador formal), a Ordem 7. Colocar o botão em `EmptyHome`. Abrir `/cadastro` ou disparar `PUT` / `POST /v1/registrations` no clique. Redesenhar seções, status vazio ou histórico vazio. Reimplementar os `GET`. Alterar a spec, o plano, `specs/005-edicao-cadastro/`, `specs/004-consulta-cadastro-salvo/`, `specs/003-primeiro-cadastro/`, `db/migrations/001-tabelas-v1.sql`, `docs/`, `back-end/src/auth/`, `back-end/src/session/`, `front-end/app/page.tsx`, `front-end/app/login-form.tsx`, `front-end/app/login-session.ts`, `front-end/app/cadastro/`, `front-end/app/layout.tsx`, `front-end/next.config.ts`, `docker-compose.yml` e `.env.example`.

## T5

- Id: T5
- Entrega: Criar `confere_envio_prova` vazio, aplicar `db/migrations/001-tabelas-v1.sql` e executar a parte HTTP dos cenários 1 a 6 no Supertest.
- Pronto quando: a Ordem 5 e a Prova HTTP do plano para os cenários 1, 2, 3, 4, 5 e 6. O banco `confere_envio_prova` existe com o DDL da 001; a suíte em `back-end/test/registration-envio.e2e-spec.ts` passou sem afrouxar o contrato. Sucesso e falha não compartilham o mesmo processo: nos cenários 1, 2 e 6, `CONFERE_EMAIL_RECIPIENT` é string não vazia; no cenário 3, `CONFERE_EMAIL_SENDER=fail`; no cenário 6, esse recipient é diferente de `nao-e-o-destinatario@exemplo.com`. A prova usa Vitest e Supertest, com `app.init()` e sem porta. Cada cenário monta o próprio Dado.

Cenário 1 — Sucesso grava a linha e não altera o cadastro (parte HTTP)

> - Dado: a conta com o cadastro de exemplo, sem envio, e o token. Na Home com cadastro.
> - Quando: a pessoa toca em **Enviar por e-mail**.
> - Então: a pessoa permanece na Home. O cliente chama `POST /v1/registrations/me/email-sends` com `Authorization: Bearer` e sem corpo. A resposta é **201**, com `id` UUID não vazio, `sent_at` em ISO-8601 com sufixo `Z` e `recipient` string não vazia (o destinatário configurado da Zello neste envio).
> - E: existe uma linha nova em `email_sends` desse cadastro com o mesmo `id`, `sent_at` e `recipient`.
> - E: `GET /v1/registrations/me` continua **200** com o cadastro de exemplo: mesmos textos, mesmos cinco `files.id`, mesmos `created_at`, `updated_at` e `truth_declared_at`. `email_send_status.state` é `sent` e `email_send_status.last_sent_at` é o `sent_at` do **201**.

Cenário 2 — Reenvio acumula e o mais recente vem primeiro (parte HTTP)

> - Dado: a conta com o cadastro de exemplo, com envio, e o token. Na Home com cadastro.
> - Quando: a pessoa toca em **Enviar por e-mail** outra vez.
> - Então: `POST /v1/registrations/me/email-sends` sem corpo responde **201**. O `id` é diferente do da linha já existente. O `sent_at` do **201** é posterior a `2026-11-21T15:30:00Z`.
> - E: `GET /v1/registrations/me/email-sends` responde **200** com dois itens. O primeiro é o do **201** (`id`, `sent_at`, `recipient`). O segundo conserva `sent_at` `2026-11-21T15:30:00Z` e `recipient` `equipe@zello.example`.
> - E: `GET /v1/registrations/me` mantém o cadastro de exemplo nos textos, arquivos, `created_at`, `updated_at` e `truth_declared_at`. `email_send_status.last_sent_at` é o `sent_at` do **201**.

Cenário 3 — Falha de envio não grava linha (parte HTTP)

> - Dado: a conta com o cadastro de exemplo, sem envio, e o token. Na Home com cadastro. O envio do e-mail não se conclui.
> - Quando: a pessoa toca em **Enviar por e-mail**.
> - Então: `POST /v1/registrations/me/email-sends` sem corpo responde **500**, `error.code` `email_send_failed`, `error.message` `Não foi possível enviar o cadastro.`, e `error.fields` ausente. Não há **201**.
> - E: não nasce linha em `email_sends`. `GET /v1/registrations/me/email-sends` continua **200** com `email_sends` igual a `[]`.
> - E: `GET /v1/registrations/me` continua **200** com o cadastro de exemplo, `email_send_status.state` `not_sent` e `last_sent_at` `null`. `updated_at` e `truth_declared_at` não avançam para este pedido.

Cenário 4 — Sem cadastro não há envio (parte HTTP)

> - Dado: a conta sem linha em `registrations` e o token dessa conta.
> - Quando: a pessoa autenticada abre a Home; e, em pedido separado, `POST /v1/registrations/me/email-sends` com `Authorization: Bearer` e sem corpo.
> - E: o pedido responde **404**, `error.code` `not_found`, `error.message` `Cadastro não encontrado.`, e `error.fields` ausente. Não há **201**. Não nasce linha em `email_sends`.

Cenário 5 — Sem sessão não envia e a pessoa volta ao login (parte HTTP)

> - Dado: a conta com o cadastro de exemplo, sem envio, e nenhum token guardado.
> - Quando: a pessoa abre o Confere e tenta chegar à Home para acionar **Enviar por e-mail**; e, em pedidos separados, `POST /v1/registrations/me/email-sends` sem `Authorization` e de novo com `Authorization` inválido.
> - E: nos dois pedidos, **401**, `error.code` `unauthenticated`, `error.message` `Sessão ausente ou expirada.`, e `error.fields` ausente. Não há **201**.
> - E: o cadastro de exemplo permanece. Não nasce linha em `email_sends`.

Cenário 6 — Corpo JSON ignorado não muda o efeito

> - Dado: a conta com o cadastro de exemplo, sem envio, e o token.
> - Quando: `POST /v1/registrations/me/email-sends` com `Authorization: Bearer` e corpo JSON `{"recipient":"nao-e-o-destinatario@exemplo.com"}`.
> - Então: a resposta não é **400**. É **201**, com `id` UUID não vazio, `sent_at` em ISO-8601 com sufixo `Z` e `recipient`. Esse `recipient` é o destinatário configurado no servidor para este envio e não é `nao-e-o-destinatario@exemplo.com`. O **201** não traz outros campos.
> - E: nasce uma linha em `email_sends` com o mesmo `id`, `sent_at` e `recipient` do **201**. O cadastro de exemplo permanece nos textos, arquivos, `created_at`, `updated_at` e `truth_declared_at`. `company.legal_name` continua `Padaria Exemplo Ltda`.

- Fora deste item: a Ordem 6 (navegador), a Ordem 7 (`DROP` final e regressão dos e2e anteriores). Alterar rotas, sender ou filtro para fazer o teste passar afrouxando mensagem ou status. Rodar a prova em `confere`, `confere_login_prova`, `confere_cadastro_prova`, `confere_consulta_prova` ou `confere_edicao_prova`. Migration nova, ORM, SMTP. Alterar a spec, o plano, `specs/005-edicao-cadastro/`, `specs/004-consulta-cadastro-salvo/`, `specs/003-primeiro-cadastro/`, `docs/`, `front-end/` para mascarar falha HTTP, `docker-compose.yml` e `.env.example`. Se um cenário falha, o chat para e relata.

## T6

- Id: T6
- Entrega: Subir esse Nest na porta 3000 e o Next na porta 3001, e executar a parte de tela dos cenários 1 a 5 no navegador.
- Pronto quando: a Ordem 6 e a Prova de tela do plano para os cenários 1, 2, 3, 4 e 5. O navegador usa `http://localhost:3001`. O token é obtido no Nest da porta 3000. O cenário 3 usa processo com `CONFERE_EMAIL_SENDER=fail`. Os cenários de sucesso usam `CONFERE_EMAIL_RECIPIENT` não vazio nesse mesmo Nest. Cada cenário de tela começa com o `sessionStorage` no estado que o Dado descreve. O Cenário 6 não tem parte de tela.

Cenário 1 — Sucesso grava a linha e não altera o cadastro (parte tela)

> - Dado: a conta com o cadastro de exemplo, sem envio, e o token. Na Home com cadastro.
> - Quando: a pessoa toca em **Enviar por e-mail**.
> - Então: a pessoa permanece na Home. O cliente chama `POST /v1/registrations/me/email-sends` com `Authorization: Bearer` e sem corpo. A resposta é **201**, com `id` UUID não vazio, `sent_at` em ISO-8601 com sufixo `Z` e `recipient` string não vazia (o destinatário configurado da Zello neste envio).
> - E: a Home relê `GET /v1/registrations/me` e `GET /v1/registrations/me/email-sends`. As seções continuam as do cadastro de exemplo. O status deixa de ser “Cadastro ainda não enviado” e reflete esse `last_sent_at`. O histórico lista esse envio. “Nenhum envio realizado.” não é o estado mostrado.

Cenário 2 — Reenvio acumula e o mais recente vem primeiro (parte tela)

> - Dado: a conta com o cadastro de exemplo, com envio, e o token. Na Home com cadastro.
> - Quando: a pessoa toca em **Enviar por e-mail** outra vez.
> - E: a pessoa permanece na Home. As seções não mudam. O histórico mostra os dois envios, o do **201** primeiro.

Cenário 3 — Falha de envio não grava linha (parte tela)

> - Dado: a conta com o cadastro de exemplo, sem envio, e o token. Na Home com cadastro. O envio do e-mail não se conclui.
> - Quando: a pessoa toca em **Enviar por e-mail**.
> - E: a pessoa permanece na Home. As seções não mudam. O status continua “Cadastro ainda não enviado”, o histórico continua “Nenhum envio realizado.” e a interface mostra `Não foi possível enviar o cadastro.`

Cenário 4 — Sem cadastro não há envio (parte tela)

> - Dado: a conta sem linha em `registrations` e o token dessa conta.
> - Quando: a pessoa autenticada abre a Home; e, em pedido separado, `POST /v1/registrations/me/email-sends` com `Authorization: Bearer` e sem corpo.
> - Então: a tela é a Home vazia (“Você ainda não tem um cadastro salvo”). **Enviar por e-mail** não está nessa tela. Nenhum `POST` parte dela.

Cenário 5 — Sem sessão não envia e a pessoa volta ao login (parte tela)

> - Dado: a conta com o cadastro de exemplo, sem envio, e nenhum token guardado.
> - Quando: a pessoa abre o Confere e tenta chegar à Home para acionar **Enviar por e-mail**; e, em pedidos separados, `POST /v1/registrations/me/email-sends` sem `Authorization` e de novo com `Authorization` inválido.
> - Então: a tela aberta é a de login. Nenhum `POST` parte da tela.

- Fora deste item: a parte HTTP dos cenários 1 a 6 no Supertest, inclusive o Cenário 6, e reescrever a Home ou as rotas para afrouxar o contrato. A Ordem 7. Nest e Next os dois na porta 3000. Migration, ORM, SMTP. Alterar a spec, o plano, `specs/005-edicao-cadastro/`, `specs/004-consulta-cadastro-salvo/`, `specs/003-primeiro-cadastro/`, `db/migrations/001-tabelas-v1.sql`, `docs/`, `docker-compose.yml` e `.env.example`. Se um cenário falha, o chat para e relata.

## T7

- Id: T7
- Entrega: Rodar de novo os e2e já existentes de login, cadastro, consulta e edição que esta entrega não deve quebrar, e apagar `confere_envio_prova`.
- Pronto quando: a Ordem 7 e o fecho da Prova do plano. O e2e de login em `back-end/test/auth-login.e2e-spec.ts`, o de cadastro em `back-end/test/registration.e2e-spec.ts`, o de consulta em `back-end/test/registration-consulta.e2e-spec.ts` e o de edição em `back-end/test/registration-edicao.e2e-spec.ts` rodaram de novo, sem edição desses arquivos para afrouxar contrato. `confere_envio_prova` foi apagado com `DROP DATABASE`, depois de as sessões nesse banco terem fechado.

> Nenhum item de fora de escopo foi implementado.

- Fora deste item: os cenários 1 a 6 desta spec. Corrigir as rotas Nest, a Home, o login, o cadastro, a consulta ou a edição. Editar esses e2e, a spec, o plano ou `db/migrations/001-tabelas-v1.sql` para passar. Login novo, criação de conta, recuperação de senha, logout e renovação de token. Schema, migration, ORM, `PUT`, `DELETE`, reimplementação dos `GET`, wizard. Alterar `specs/005-edicao-cadastro/`, `specs/004-consulta-cadastro-salvo/`, `specs/003-primeiro-cadastro/`, `specs/001-tabelas-v1/`, `specs/002-login-convidado/`, `docs/`, `back-end/src/main.ts`, `docker-compose.yml` e `.env.example`. Se o e2e falha, o chat para e relata.

## Verificação final

Chat separado. Executa os seis cenários da spec e não corrige nada nesse turno.

Pronto quando, definição de pronto da spec, copiada:

> Os seis cenários passaram: **Enviar por e-mail** na Home do Next.js e `POST /v1/registrations/me/email-sends` no NestJS (**201**/**401**/**404**/**500**). Nenhum item de fora de escopo foi implementado.

Esse turno não corrige código, spec, plano nem documentos.
