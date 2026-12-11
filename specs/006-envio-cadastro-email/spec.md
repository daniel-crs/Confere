# Spec 006 — Implementar o envio do cadastro por e-mail

- Task: https://app.clickup.com/t/86e42nn6r
- Objetivo: A partir da Home com cadastro, o envio do persistido à equipe Zello grava o sucesso em `email_sends` sem alterar o cadastro, e a Home mostra status e histórico atualizados.
- Fontes: `specs/constitution.md` (arquivo ausente no repositório; nenhuma regra de constituição entrou nesta spec), `docs/prd.md`, `docs/documento-requisitos.md`, `docs/documentacao-endpoints.md`, `docs/modelo-banco.md`, `docs/mapeamento-fluxos-prototipo.md`, `specs/001-tabelas-v1/spec.md` (fronteira: a tabela `email_sends` já está no DDL), `specs/003-primeiro-cadastro/spec.md` (fronteira: Home vazia e **404** sem cadastro), `specs/004-consulta-cadastro-salvo/spec.md` (fronteira: `GET` da Home, status e histórico; **Enviar por e-mail** ficou de fora), `specs/005-edicao-cadastro/spec.md` (fronteira: `PUT`, wizard e declaração), descrição da task [Implementar o envio do cadastro por e-mail](https://app.clickup.com/t/86e42nn6r)

## Dentro do escopo

No Next.js (`front-end`), a partir da Home com cadastro:

- **Enviar por e-mail** dispara o envio do cadastro já salvo para a equipe Zello.
- O clique não altera os dados das seções. A pessoa permanece na Home.
- Depois do sucesso, a Home relê o status e o histórico e passa a refletir a linha nova.
- Na falha, a Home continua com as seções, o status e o histórico de antes do clique.
- Sem cadastro salvo, a Home vazia não oferece **Enviar por e-mail**.
- Sem sessão, a pessoa volta ao login e o envio não ocorre.

No NestJS (`back-end`):

- `POST /v1/registrations/me/email-sends` (R08), com `Authorization: Bearer` e sem corpo. JSON enviado junto é ignorado.
- O servidor lê o agregado já salvo. O conteúdo do cadastro não muda. O que sai é a última confirmação, não um preenchimento ainda aberto.
- Sucesso: **201** com `id`, `sent_at` e `recipient`, e uma linha nova em `email_sends`. Reenvio acrescenta outra linha.
- Falha de envio: **500**, `error.code` `email_send_failed`, `error.message` `Não foi possível enviar o cadastro.` Nenhuma linha nova; o cadastro permanece.
- Sem cadastro: **404**, `error.code` `not_found`. Sem sessão: **401**, `error.code` `unauthenticated`.

## Fora do escopo

- Reimplementar `GET /v1/registrations/me`, `GET /v1/files/{id}` e `GET /v1/registrations/me/email-sends`, e redesenhar seções, status vazio ou histórico vazio. A task [Implementar a consulta do cadastro salvo](https://app.clickup.com/t/86e42nn6m) permanece; esta spec só faz a Home reler status e histórico depois do `POST`.
- `POST /v1/registrations`, `PUT /v1/registrations/me`, wizard e declaração. A task [Implementar a edição do cadastro](https://app.clickup.com/t/86e42nn6n) permanece. A task [Implementar o primeiro cadastro até salvar](https://app.clickup.com/t/86e42nn6k) permanece.
- `DELETE /v1/registrations/me` e **Excluir tudo**.
- Login, criação de conta, recuperação de senha, logout e renovação de token. A task [Implementar o login do usuário convidado](https://app.clickup.com/t/86e42nn7w) permanece como está.
- Schema, migration e ORM. A tabela `email_sends` já está no DDL da spec 001.
- Transporte do e-mail, assunto, corpo da mensagem, endereço concreto e o nome da configuração do destinatário. O contrato observável não depende deles.
- Adequação desktop do protótipo além do necessário para **Enviar por e-mail** na Home com cadastro.

## Decisões já fechadas

| Decisão | Escolha |
| --- | --- |
| Onde o código mora | NestJS em `back-end`, Next.js em `front-end` |
| Quem usa | Pessoa autenticada com cadastro já persistido. Sem sessão, o envio não ocorre e a pessoa volta ao login. Sem cadastro salvo, não há envio |
| Acionamento | **Enviar por e-mail** na Home com cadastro. O clique mantém a Home e não altera os dados das seções |
| Rota | `POST /v1/registrations/me/email-sends`, `Authorization: Bearer`, sem corpo. JSON enviado junto é ignorado e não produz **400** |
| O que é enviado | O agregado já salvo (última confirmação). O `POST` não grava rascunho nem substitui empresa, endereço, representante, banco, documentos ou arquivos |
| O que não muda no cadastro | Textos, arquivos, `files.id`, `created_at`, `updated_at` e `truth_declared_at`. Filhos de `registrations` permanecem. O `POST` não apaga linhas antigas de `email_sends` |
| Sucesso | **201** com `id` (uuid da linha criada), `sent_at` (ISO-8601 com sufixo `Z`, instante do sucesso) e `recipient` (string não vazia). Insere uma linha em `email_sends` |
| Linha em `email_sends` | `id`, `registration_id` do cadastro, `sent_at` e `recipient` iguais aos do **201**. `created_at` é a auditoria de inserção, igual a `sent_at` na prática, como o modelo já descreve. Só nasce no sucesso |
| Reenvio | Cada sucesso acrescenta outra linha. A lista já existente, ordenada por `sent_at` decrescente, passa a ter a mais recente primeiro |
| Destinatário | Equipe Zello. O endereço é configuração do servidor. `recipient` é o configurado no momento daquele envio. `equipe@zello.example` ilustra o campo; não é o endereço real exigido por esta spec |
| Contrato observável | Não depende do transporte, do assunto, do corpo da mensagem nem do nome da configuração. Os cenários provam o HTTP, a linha em `email_sends` e a Home |
| Status derivado | Continua o da consulta: sem linhas, `email_send_status.state` `not_sent` e `last_sent_at` `null`; com uma ou mais, `state` `sent` e `last_sent_at` o maior `sent_at`. Depois do sucesso, a Home relê `GET /v1/registrations/me` e `GET /v1/registrations/me/email-sends` e mostra esse estado |
| Texto na Home | Sem envio: “Cadastro ainda não enviado” e histórico “Nenhum envio realizado.” Com o sucesso desta spec, o status reflete `sent` e `last_sent_at`, e o histórico lista a linha nova (a mais recente primeiro). Esta spec não redesenha esses textos |
| Falha de envio | **500**, `error.code` `email_send_failed`, `error.message` `Não foi possível enviar o cadastro.`, `error.fields` ausente. Nenhuma linha nova. Cadastro, status e histórico permanecem os de antes. A pessoa permanece na Home e a interface mostra essa frase |
| Sem cadastro | **404**, `error.code` `not_found`, `error.message` `Cadastro não encontrado.`, `error.fields` ausente, antes de tratar o corpo. A Home vazia (“Você ainda não tem um cadastro salvo”) não mostra **Enviar por e-mail** |
| Sessão ausente ou expirada | **401**, `error.code` `unauthenticated`, `error.message` `Sessão ausente ou expirada.`, `error.fields` ausente. A tela aberta é a de login |
| Ordem do status nesta rota | 1. sessão **401**; 2. sem cadastro **404**; 3. falha ao enviar **500**, com o estado anterior intacto |
| Conta | Já existe. Esta spec não cria linha em `users` nem o primeiro cadastro |

## Decisões em aberto

Nenhuma.

O prazo do token não está publicado. O efeito já está fechado: sessão ausente ou tratada como expirada devolve a pessoa ao login, com **401** `unauthenticated` na rota autenticada. Os cenários abaixo não usam uma duração.

Transporte, assunto, corpo do e-mail e o nome da configuração do destinatário também não estão publicados. Não impedem implementar: o contrato observável não depende deles, e os cenários abaixo não os fixam.

## Cenários de aceite

Cada cenário usa só o próprio Dado. A pessoa, quando o cenário de tela a cita, já está autenticada com o token do login, salvo quando o Dado diz que não há sessão. A conta desse token é `users.email = convidado@exemplo.com`, já existente, com cadastro gravado, salvo quando o Dado remove essa linha.

**Cadastro de exemplo.** Onde o Dado fala em cadastro gravado para essa conta, o agregado é o da última confirmação com os mesmos valores publicados no objeto Cadastro de `docs/documentacao-endpoints.md` (Padaria Exemplo / Maria Souza), inclusive os cinco `files.id` e `download_path` do exemplo, salvo quando o Dado altera status de envio ou fala de outra conta.

**Sem envio.** Zero linhas em `email_sends` para esse `registration_id`. No objeto Cadastro, `email_send_status.state` é `not_sent` e `last_sent_at` é `null`. Na Home, o status é “Cadastro ainda não enviado” e o histórico é “Nenhum envio realizado.”

**Com envio.** Uma linha em `email_sends` com `sent_at` `2026-11-21T15:30:00Z` e `recipient` `equipe@zello.example`, salvo quando o Dado diz o contrário. `email_send_status.state` é `sent` e `last_sent_at` é esse `sent_at`.

### Cenário 1 — Sucesso grava a linha e não altera o cadastro

- Dado: a conta com o cadastro de exemplo, sem envio, e o token. Na Home com cadastro.
- Quando: a pessoa toca em **Enviar por e-mail**.
- Então: a pessoa permanece na Home. O cliente chama `POST /v1/registrations/me/email-sends` com `Authorization: Bearer` e sem corpo. A resposta é **201**, com `id` UUID não vazio, `sent_at` em ISO-8601 com sufixo `Z` e `recipient` string não vazia (o destinatário configurado da Zello neste envio).
- E: existe uma linha nova em `email_sends` desse cadastro com o mesmo `id`, `sent_at` e `recipient`.
- E: `GET /v1/registrations/me` continua **200** com o cadastro de exemplo: mesmos textos, mesmos cinco `files.id`, mesmos `created_at`, `updated_at` e `truth_declared_at`. `email_send_status.state` é `sent` e `email_send_status.last_sent_at` é o `sent_at` do **201**.
- E: a Home relê `GET /v1/registrations/me` e `GET /v1/registrations/me/email-sends`. As seções continuam as do cadastro de exemplo. O status deixa de ser “Cadastro ainda não enviado” e reflete esse `last_sent_at`. O histórico lista esse envio. “Nenhum envio realizado.” não é o estado mostrado.

### Cenário 2 — Reenvio acumula e o mais recente vem primeiro

- Dado: a conta com o cadastro de exemplo, com envio, e o token. Na Home com cadastro.
- Quando: a pessoa toca em **Enviar por e-mail** outra vez.
- Então: `POST /v1/registrations/me/email-sends` sem corpo responde **201**. O `id` é diferente do da linha já existente. O `sent_at` do **201** é posterior a `2026-11-21T15:30:00Z`.
- E: `GET /v1/registrations/me/email-sends` responde **200** com dois itens. O primeiro é o do **201** (`id`, `sent_at`, `recipient`). O segundo conserva `sent_at` `2026-11-21T15:30:00Z` e `recipient` `equipe@zello.example`.
- E: `GET /v1/registrations/me` mantém o cadastro de exemplo nos textos, arquivos, `created_at`, `updated_at` e `truth_declared_at`. `email_send_status.last_sent_at` é o `sent_at` do **201**.
- E: a pessoa permanece na Home. As seções não mudam. O histórico mostra os dois envios, o do **201** primeiro.

### Cenário 3 — Falha de envio não grava linha

- Dado: a conta com o cadastro de exemplo, sem envio, e o token. Na Home com cadastro. O envio do e-mail não se conclui.
- Quando: a pessoa toca em **Enviar por e-mail**.
- Então: `POST /v1/registrations/me/email-sends` sem corpo responde **500**, `error.code` `email_send_failed`, `error.message` `Não foi possível enviar o cadastro.`, e `error.fields` ausente. Não há **201**.
- E: não nasce linha em `email_sends`. `GET /v1/registrations/me/email-sends` continua **200** com `email_sends` igual a `[]`.
- E: `GET /v1/registrations/me` continua **200** com o cadastro de exemplo, `email_send_status.state` `not_sent` e `last_sent_at` `null`. `updated_at` e `truth_declared_at` não avançam para este pedido.
- E: a pessoa permanece na Home. As seções não mudam. O status continua “Cadastro ainda não enviado”, o histórico continua “Nenhum envio realizado.” e a interface mostra `Não foi possível enviar o cadastro.`

### Cenário 4 — Sem cadastro não há envio

- Dado: a conta sem linha em `registrations` e o token dessa conta.
- Quando: a pessoa autenticada abre a Home; e, em pedido separado, `POST /v1/registrations/me/email-sends` com `Authorization: Bearer` e sem corpo.
- Então: a tela é a Home vazia (“Você ainda não tem um cadastro salvo”). **Enviar por e-mail** não está nessa tela. Nenhum `POST` parte dela.
- E: o pedido responde **404**, `error.code` `not_found`, `error.message` `Cadastro não encontrado.`, e `error.fields` ausente. Não há **201**. Não nasce linha em `email_sends`.

### Cenário 5 — Sem sessão não envia e a pessoa volta ao login

- Dado: a conta com o cadastro de exemplo, sem envio, e nenhum token guardado.
- Quando: a pessoa abre o Confere e tenta chegar à Home para acionar **Enviar por e-mail**; e, em pedidos separados, `POST /v1/registrations/me/email-sends` sem `Authorization` e de novo com `Authorization` inválido.
- Então: a tela aberta é a de login. Nenhum `POST` parte da tela.
- E: nos dois pedidos, **401**, `error.code` `unauthenticated`, `error.message` `Sessão ausente ou expirada.`, e `error.fields` ausente. Não há **201**.
- E: o cadastro de exemplo permanece. Não nasce linha em `email_sends`.

### Cenário 6 — Corpo JSON ignorado não muda o efeito

- Dado: a conta com o cadastro de exemplo, sem envio, e o token.
- Quando: `POST /v1/registrations/me/email-sends` com `Authorization: Bearer` e corpo JSON `{"recipient":"nao-e-o-destinatario@exemplo.com"}`.
- Então: a resposta não é **400**. É **201**, com `id` UUID não vazio, `sent_at` em ISO-8601 com sufixo `Z` e `recipient`. Esse `recipient` é o destinatário configurado no servidor para este envio e não é `nao-e-o-destinatario@exemplo.com`. O **201** não traz outros campos.
- E: nasce uma linha em `email_sends` com o mesmo `id`, `sent_at` e `recipient` do **201**. O cadastro de exemplo permanece nos textos, arquivos, `created_at`, `updated_at` e `truth_declared_at`. `company.legal_name` continua `Padaria Exemplo Ltda`.

## Definição de pronto

Os seis cenários passaram: **Enviar por e-mail** na Home do Next.js e `POST /v1/registrations/me/email-sends` no NestJS (**201**/**401**/**404**/**500**). Nenhum item de fora de escopo foi implementado.
