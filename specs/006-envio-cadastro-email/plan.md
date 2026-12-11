# Plano 006 — Implementar o envio do cadastro por e-mail

- Spec: specs/006-envio-cadastro-email/spec.md

## Abordagem

A entrega acrescenta `POST /v1/registrations/me/email-sends` no NestJS (`back-end`) e o acionamento **Enviar por e-mail** na Home com cadastro do Next.js (`front-end`), em cima do que as specs 003, 004 e 005 já deixaram: sessão em memória, `SessionGuard`, `RegistrationRequiresGuard`, filtro de envelope, `GET /v1/registrations/me` com `email_send_status` derivado, `GET /v1/registrations/me/email-sends` ordenado por `sent_at` decrescente, e a Home que já mostra seções, status e histórico. Não grava DDL. A linha nova usa SQL parametrizado pelo driver `pg`. Não entra ORM.

No Nest, a rota entra no mesmo controller de cadastro, atrás de `SessionGuard` e `RegistrationRequiresGuard`, sem schema de corpo e sem interceptor multipart. A ordem de status é a da spec: sessão **401**; sem cadastro **404** antes de tratar o corpo; falha ao enviar **500**; sucesso **201**. O `RegistrationExistsGuard` do `POST /v1/registrations` não serve aqui.

`sendOwn` lê o agregado já salvo desse `user_id`. O conteúdo de `registrations`, filhos e `files` não é atualizado. O passo de envio recebe essa última confirmação. Só depois que ele resolve, o repositório insere uma linha em `email_sends` e a resposta **201** devolve `id`, `sent_at` e `recipient` dessa linha. Reenvio insere outra linha e não apaga as anteriores. Se o passo de envio não conclui, a resposta é **500** `email_send_failed` e o `INSERT` não ocorre.

No cliente, `RegisteredHome` ganha **Enviar por e-mail**. O clique permanece na Home, não abre `/cadastro` e não altera os dados das seções no estado já carregado. O pedido é `POST /v1/registrations/me/email-sends` com `Authorization: Bearer` e sem corpo. No **201**, a Home chama de novo `GET /v1/registrations/me` e `GET /v1/registrations/me/email-sends` e passa a mostrar o status e o histórico que esses GETs já renderizam. No **500**, seções, status e histórico ficam os de antes do clique e a interface mostra `Não foi possível enviar o cadastro.` A Home vazia não ganha o botão. Sem `confere.login`, a tela continua o login e nenhum `POST` parte dela.

A prova HTTP sobe o Nest em memória, com Supertest, sobre `confere_envio_prova`, e não executa `main.ts`. A prova de tela sobe esse Nest na porta 3000 e o Next na porta 3001. O navegador usa `http://localhost:3001`.

## Arquivos

| Caminho | Papel |
| --- | --- |
| `back-end/src/registration/registration.email-sender.ts` | Passo de envio: devolve o destinatário configurado ou falha antes do `INSERT`. `CONFERE_EMAIL_SENDER=fail` seleciona a falha. |
| `back-end/src/registration/registration.service.ts` | `sendOwn`: lê o agregado salvo, chama o sender e só então pede o insert. **404** se a leitura não achar cadastro. **500** se o sender falhar. |
| `back-end/src/registration/registration.repository.ts` | `INSERT` em `email_sends` com `registration_id`, `sent_at`, `recipient` e `created_at` iguais ao instante do sucesso. Devolve `id`, `sent_at` e `recipient`. |
| `back-end/src/registration/registration.controller.ts` | `POST me/email-sends` com os dois guards, sem `@Body` e sem multipart. **201** só com `id`, `sent_at` e `recipient`. |
| `back-end/src/registration/registration.module.ts` | Provider do sender, no mesmo estilo do `RegistrationWriter`. |
| `back-end/src/http/contract-exception.filter.ts` | Ramo `email_send_failed` / `Não foi possível enviar o cadastro.` sem `error.fields`. |
| `back-end/src/http/contract-exception.filter.spec.ts` | Prova unitária desse ramo, junto dos códigos que o filtro já cobre. |
| `back-end/test/registration-envio.e2e-spec.ts` | Prova HTTP dos cenários 1 a 6 na parte de API. |
| `front-end/app/home/page.tsx` | Botão **Enviar por e-mail** na Home com cadastro, releitura dos dois GETs no **201** e a frase de falha no **500**. |
| `.env.example` | Publica o nome `CONFERE_EMAIL_RECIPIENT` sem fixar o endereço. |

Permanecem intocados: `specs/006-envio-cadastro-email/spec.md`, `specs/005-edicao-cadastro/`, `specs/004-consulta-cadastro-salvo/`, `specs/003-primeiro-cadastro/`, `specs/001-tabelas-v1/`, `specs/002-login-convidado/`, `db/migrations/001-tabelas-v1.sql`, `docs/`, `back-end/src/auth/`, `back-end/src/session/` (mapa, interceptor e guard como a 003 fixou), `back-end/src/postal-code/`, `back-end/src/main.ts`, `back-end/src/app.controller.ts`, `back-end/src/app.service.ts`, `back-end/src/app.module.ts` (o pipe global e o filtro já registrados permanecem; o ramo novo mora no filtro), `back-end/src/registration/registration.schema.ts`, `back-end/src/registration/registration.multipart.ts`, `back-end/src/registration/registration.writer.ts`, `back-end/src/registration/registration-exists.guard.ts`, `back-end/src/registration/registration-requires.guard.ts`, `back-end/src/registration/file-store.ts`, `back-end/src/files/`, `front-end/app/page.tsx`, `front-end/app/login-form.tsx`, `front-end/app/login-session.ts`, `front-end/app/cadastro/`, `front-end/app/layout.tsx`, `front-end/next.config.ts`, `docker-compose.yml`. Não entram migration, entidade de ORM, `PUT`, `DELETE`, reimplementação dos `GET`, wizard, declaração, nem redesenho de seções, status vazio ou histórico vazio.

## Decisões técnicas

- A rota não declara `@Body`. O pipe global `StandardSchemaValidationPipe` só valida parâmetro com schema; JSON junto não produz **400** e não altera `recipient`. Os guards rodam antes do handler: sessão ausente responde **401** e cadastro ausente responde **404** antes de qualquer uso do corpo.
- Destinatário: `CONFERE_EMAIL_RECIPIENT`, lido no processo no momento do envio. O `recipient` do **201** e da linha é essa string. A prova de sucesso define um valor não vazio, diferente de `nao-e-o-destinatario@exemplo.com`. `equipe@zello.example` continua só o exemplo da linha que o Dado “com envio” insere; não é o endereço exigido desta entrega.
- Passo de envio: `RegistrationEmailSender.send` recebe o `RegistrationView` já lido e, no sender padrão, conclui quando `CONFERE_EMAIL_RECIPIENT` é string não vazia, devolvendo esse recipient. Transporte, assunto e corpo ficam de fora do que a prova afirma: a spec os deixou fora do contrato observável. O sender padrão não abre SMTP. Recipient ausente ou vazio é envio que não conclui.
- Falha determinística: `CONFERE_EMAIL_SENDER=fail` instancia o sender que rejeita antes do `INSERT`, no mesmo estilo de `CONFERE_REGISTRATION_WRITER=fail`. O service traduz essa rejeição em `EmailSendFailedException`. O filtro responde **500**, `error.code` `email_send_failed`, `error.message` `Não foi possível enviar o cadastro.`, sem `error.fields`.
- Ordem no service: ler o agregado; enviar; inserir; responder **201** com a linha inserida. `sent_at` é o instante em que o envio concluiu, serializado em ISO-8601 com sufixo `Z` como as outras datas do cadastro. O `INSERT` grava `created_at` com o mesmo instante. `id` vem do banco (`gen_random_uuid()`).
- Home: o botão existe só em `RegisteredHome`. No **201**, a mesma `loadRegisteredHome` preenche de novo cadastro e histórico; o texto de status já existente (“Cadastro ainda não enviado” ou “Enviado em” mais `last_sent_at`) e a lista já existente não são redesenhados. No **500**, o estado React anterior permanece e a frase do erro aparece na Home. **401** nesse `POST` usa o mesmo `onUnauthenticated` que já abre o login.
- Banco da prova: `confere_envio_prova`, criado vazio no `postgres:18` do compose, com o SQL da spec 001 aplicado uma vez. `DATABASE_URL` da prova aponta para ele. `confere`, `confere_login_prova`, `confere_cadastro_prova`, `confere_consulta_prova` e `confere_edicao_prova` não entram nesta prova.

## Prova

Servidor de dados: `postgres:18` do compose, com `SHOW server_version_num` maior ou igual a `130000`. Cada cenário monta o próprio Dado e não herda linha nem token. Ao começar, a prova apaga as linhas de `email_sends`, `registration_documents`, `legal_representatives`, `bank_accounts`, `company_addresses`, `company_profiles`, `registrations`, `files` e `users`, na ordem que as FKs permitem, esvazia o mapa de tokens e limpa o diretório de binários da prova.

A conta `convidado@exemplo.com`, quando o Dado a cita, entra por `INSERT` em `users` com `password_hash` de `senha-exemplo` gerado por `PasswordHasher` com `logN: 10`. O token dessa conta é o `token` do `POST /v1/auth/login` nesse processo.

**Cadastro de exemplo gravado:** uma `registrations` desse `user_id` com `truth_declared_at` preenchido; filhos; quatro `registration_documents`; cinco `files` com os ids e metadados do exemplo quando o cenário os nomeia; binários no `FileStore`. **Sem envio:** zero `email_sends`. **Com envio:** uma linha com `sent_at` `2026-11-21T15:30:00Z` e `recipient` `equipe@zello.example`.

Nos cenários de sucesso, o processo Nest tem `CONFERE_EMAIL_RECIPIENT` definido com string não vazia. No cenário 3, o processo tem `CONFERE_EMAIL_SENDER=fail`. Sucesso e falha não compartilham o mesmo processo.

A prova HTTP é Vitest e Supertest, com `app.init()` e sem porta. A prova de tela usa o navegador em `http://localhost:3001`, contra o Nest em 3000. Cada cenário de tela começa com o `sessionStorage` no estado que o Dado descreve.

### Cenário 1 — Sucesso grava a linha e não altera o cadastro

Prova mista. Dado montado: a conta com o cadastro de exemplo, sem envio, e o token. HTTP: `POST /v1/registrations/me/email-sends` com Bearer e sem corpo responde **201** com `id` UUID não vazio, `sent_at` em ISO-8601 com `Z` e `recipient` igual a `CONFERE_EMAIL_RECIPIENT`. A linha em `email_sends` tem o mesmo `id`, `sent_at` e `recipient`. `GET /v1/registrations/me` continua **200** com os textos, os cinco `files.id`, `created_at`, `updated_at` e `truth_declared_at` do exemplo; `email_send_status.state` é `sent` e `last_sent_at` é o `sent_at` do **201**. Tela: na Home com cadastro, **Enviar por e-mail** dispara esse `POST`; a pessoa permanece na Home; as seções continuam as do exemplo; o status deixa de ser “Cadastro ainda não enviado” e mostra esse `last_sent_at`; o histórico lista o envio e não mostra “Nenhum envio realizado.” A rede da tela também mostra a releitura de `GET /v1/registrations/me` e `GET /v1/registrations/me/email-sends`.

### Cenário 2 — Reenvio acumula e o mais recente vem primeiro

Prova mista. Dado montado: a conta com o cadastro de exemplo, com envio, e o token. HTTP: o `POST` sem corpo responde **201** com `id` diferente do da linha já existente e `sent_at` posterior a `2026-11-21T15:30:00Z`. `GET /v1/registrations/me/email-sends` responde **200** com dois itens: o primeiro é o do **201**; o segundo conserva `sent_at` `2026-11-21T15:30:00Z` e `recipient` `equipe@zello.example`. `GET /v1/registrations/me` mantém textos, arquivos e os três instantes do exemplo; `email_send_status.last_sent_at` é o `sent_at` do **201**. Tela: a pessoa permanece na Home, as seções não mudam e o histórico mostra os dois envios, o do **201** primeiro.

### Cenário 3 — Falha de envio não grava linha

Prova mista. Dado montado: a conta com o cadastro de exemplo, sem envio, o token, e o processo com `CONFERE_EMAIL_SENDER=fail`. HTTP: o `POST` sem corpo responde **500**, `email_send_failed`, `Não foi possível enviar o cadastro.`, sem `error.fields`. Não há **201**. `GET /v1/registrations/me/email-sends` continua **200** com `email_sends` igual a `[]`. `GET /v1/registrations/me` continua **200** com o exemplo, `state` `not_sent` e `last_sent_at` `null`. `updated_at` e `truth_declared_at` não avançam para este pedido. Tela: a pessoa permanece na Home; as seções não mudam; o status continua “Cadastro ainda não enviado”; o histórico continua “Nenhum envio realizado.”; a interface mostra `Não foi possível enviar o cadastro.`

### Cenário 4 — Sem cadastro não há envio

Prova mista. Dado montado: a conta sem linha em `registrations` e o token com `has_registration` `false`. Tela: a Home vazia mostra “Você ainda não tem um cadastro salvo” e não mostra **Enviar por e-mail**. Nenhum `POST` parte dela. HTTP, em pedido separado: `POST /v1/registrations/me/email-sends` com Bearer e sem corpo responde **404**, `not_found`, `Cadastro não encontrado.`, sem `error.fields`. Não há **201**. Não nasce linha em `email_sends`.

### Cenário 5 — Sem sessão não envia e a pessoa volta ao login

Prova mista. Dado montado: a conta com o cadastro de exemplo, sem envio, e nenhum token guardado. Tela: a pessoa abre o Confere e tenta chegar à Home para acionar **Enviar por e-mail**. A tela aberta é a de login. Nenhum `POST` parte da tela. HTTP, em pedidos separados: `POST` sem `Authorization` e `POST` com `Authorization` inválido respondem **401**, `unauthenticated`, `Sessão ausente ou expirada.`, sem `error.fields`. Não há **201**. O cadastro de exemplo permanece. Não nasce linha em `email_sends`.

### Cenário 6 — Corpo JSON ignorado não muda o efeito

Prova HTTP. Dado montado: a conta com o cadastro de exemplo, sem envio, o token, e `CONFERE_EMAIL_RECIPIENT` diferente de `nao-e-o-destinatario@exemplo.com`. `POST /v1/registrations/me/email-sends` com Bearer e corpo `{"recipient":"nao-e-o-destinatario@exemplo.com"}` não responde **400**. Responde **201** com `id` UUID não vazio, `sent_at` em ISO-8601 com `Z` e `recipient` igual ao configurado. O **201** não traz outros campos. A linha em `email_sends` repete `id`, `sent_at` e `recipient`. O cadastro de exemplo permanece nos textos, arquivos, `created_at`, `updated_at` e `truth_declared_at`. `company.legal_name` continua `Padaria Exemplo Ltda`.

A definição de pronto fecha quando os seis cenários passaram e o diff desta entrega contém **Enviar por e-mail** na Home e `POST /v1/registrations/me/email-sends` (**201**/**401**/**404**/**500**). Não contém schema, migration, ORM, `PUT`, `DELETE`, reimplementação dos `GET` nem wizard.

## Ordem

1. Gravar o sender (`CONFERE_EMAIL_RECIPIENT` e `CONFERE_EMAIL_SENDER=fail`) e o ramo `email_send_failed` no filtro.
2. Gravar o `INSERT` em `email_sends` e `sendOwn`, com insert só depois do sender resolver e sem alterar o cadastro.
3. Expor `POST /v1/registrations/me/email-sends` no controller, sem corpo, na ordem **401** → **404** → **500** / **201**.
4. Acrescentar **Enviar por e-mail** na Home com cadastro, reler os dois GETs no **201** e mostrar a frase de falha no **500**, sem botão na Home vazia.
5. Criar `confere_envio_prova` vazio, aplicar `db/migrations/001-tabelas-v1.sql` e executar a parte HTTP dos cenários 1 a 6 no Supertest.
6. Subir esse Nest na porta 3000 e o Next na porta 3001, e executar a parte de tela dos cenários 1 a 5 no navegador.
7. Rodar de novo os e2e já existentes de login, cadastro, consulta e edição que esta entrega não deve quebrar, e apagar `confere_envio_prova`.

## Riscos

- **Insert antes do envio.** Gravar `email_sends` e só então chamar o sender faz o cenário 3 nascer linha no **500**.
- **Sender que ignora a falha.** Tratar `CONFERE_EMAIL_SENDER=fail` como sucesso, ou responder **500** genérico sem `email_send_failed`, reprova o cenário 3.
- **Recipient vindo do JSON.** Ler `body.recipient` faz o cenário 6 devolver `nao-e-o-destinatario@exemplo.com` ou **400**.
- **Schema de corpo na rota.** `@Body` com schema, mesmo permissivo, pode transformar JSON junto em **400** e reprova o cenário 6.
- **RegistrationExistsGuard no POST de envio.** Esse guard responde **409** quando o cadastro existe e inverte o contrato desta rota.
- **404 depois do corpo, ou 500 antes do 404.** Validar ou enviar antes de checar cadastro inverte a ordem da spec e pode mascarar o cenário 4.
- **Update do agregado no envio.** Qualquer escrita em textos, arquivos, `updated_at` ou `truth_declared_at` reprova os cenários 1, 3 e 6.
- **Apagar histórico no reenvio.** `DELETE` ou replace de `email_sends` reprova o cenário 2. O segundo item tem de conservar `equipe@zello.example`.
- **GET reimplementado.** Mudar ordenação, status derivado ou o formato do histórico para “fazer a Home atualizar” quebra a prova da 004. Esta entrega só relê os GETs que já existem.
- **Botão na Home vazia.** Colocar **Enviar por e-mail** em `EmptyHome` reprova o cenário 4.
- **Navegação no clique.** Abrir `/cadastro` ou disparar `PUT`/`POST /v1/registrations` tira a pessoa da Home e reprova os cenários 1 e 2.
- **500 limpando a Home.** Substituir seções, status ou histórico pelo erro, em vez de manter o estado anterior e mostrar a frase, reprova o cenário 3.
- **Relê só um GET.** Atualizar o status sem o histórico, ou o contrário, deixa a Home fora do que o cenário 1 exige.
- **Processo único para sucesso e falha.** `CONFERE_EMAIL_SENDER` é lido na criação do provider. O cenário 3 precisa do próprio processo Nest.
- **Recipient vazio na prova de sucesso.** Sem `CONFERE_EMAIL_RECIPIENT` não vazio, o sender padrão não conclui e os cenários 1, 2 e 6 caem em **500**.
- **Mapa em outro processo.** Token do Supertest não existe no Nest da porta 3000. Cada prova obtém o Bearer no processo que vai recebê-lo. A prova de tela usa o mesmo `CONFERE_EMAIL_RECIPIENT` desse Nest.
- **Banco.** A prova só usa `confere_envio_prova`. Sessão aberta impede o `DROP DATABASE`. Duas provas ao mesmo tempo no mesmo nome se atropelam. Os e2e de login, cadastro, consulta e edição continuam nos bancos que já usam.
- **Portas.** Nest e Next os dois em 3000 impedem a prova de tela. O Next fica em 3001 e o encaminhamento já existente aponta para o Nest em 3000.
- **Migration ou SMTP nesta entrega.** DDL novo, assunto, corpo ou cliente de e-mail que a prova precise afirmar puxam item fora do contrato observável e fogem desta prova.
