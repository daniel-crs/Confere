# Spec 004 — Implementar a consulta do cadastro salvo

- Task: https://app.clickup.com/t/86e42nn6m
- Objetivo: A Home com cadastro mostra as seções da última confirmação, o status de envio e o histórico (vazio explícito), e o download entrega só arquivos do próprio usuário.
- Fontes: `specs/constitution.md` (arquivo ausente no repositório; nenhuma regra de constituição entrou nesta spec), `docs/prd.md`, `docs/documento-requisitos.md`, `docs/documentacao-endpoints.md`, `docs/modelo-banco.md`, `docs/mapeamento-fluxos-prototipo.md`, `specs/003-primeiro-cadastro/spec.md` (fronteira: **404**/Home vazia já entregues; **200**/Home com seções ficaram de fora), descrição da task [Implementar a consulta do cadastro salvo](https://app.clickup.com/t/86e42nn6m)

## Dentro do escopo

No NestJS (`back-end`):

- `GET /v1/registrations/me` com **200** e o objeto Cadastro quando o usuário autenticado tem cadastro (R05). A leitura não altera dados. O **404** sem cadastro permanece o da spec 003 (estado vazio da Home).
- `GET /v1/files/{id}`: corpo binário do arquivo cujo `id` é o de `files` publicado em `download_path`. Só o dono baixa. Arquivo inexistente ou de outro usuário responde o mesmo **404**.
- `GET /v1/registrations/me/email-sends`: lista de envios bem-sucedidos do cadastro salvo. Lista vazia é **200** com `email_sends: []` e significa “ainda não enviado”. Sem cadastro, a lista não existe (**404**).

No Next.js (`front-end`), a Home com cadastro:

- Mostra empresa, endereço, representante, banco e documentos como foram confirmados na última gravação.
- Mostra o status de envio derivado (`not_sent` / `sent`) e o histórico.
- Histórico sem envios aparece de forma explícita.
- Download usa `download_path` / `GET /v1/files/{id}` e só alcança arquivos do próprio cadastro.

Sem cadastro, a Home continua vazia (comportamento **404** já da 003). Sem sessão, o cadastro salvo não aparece; a pessoa volta ao login.

## Fora do escopo

- Login, criação de conta, recuperação de senha, logout e renovação de token. A task [Implementar o login do usuário convidado](https://app.clickup.com/t/86e42nn7w) permanece como está.
- Wizard, `POST /v1/registrations`, `GET /v1/postal-codes/{postal_code}` e o **404** de `GET /v1/registrations/me` no estado sem cadastro. A task [Implementar o primeiro cadastro até salvar](https://app.clickup.com/t/86e42nn6k) permanece como está; esta spec só completa o **200** e a Home com cadastro.
- Schema, migration e qualquer tabela nova. O DDL permanece o da spec 001.
- `PUT /v1/registrations/me` (R06), `DELETE /v1/registrations/me` (R07) e `POST /v1/registrations/me/email-sends` (R08).
- Controles e fluxos de **Atualizar dados**, **Editar** seção a partir da Home, **Excluir tudo** e **Enviar por e-mail**. O item 4 do comportamento esperado de R05 em `docs/documento-requisitos.md` e a Home do mapeamento nomeiam esses acionamentos; o “O que fazer” e o “Pronto quando” desta task, o caminho feliz de R05 no PRD e as tasks R06–R08 os deixam para as entregas de edição, exclusão e envio. Esta spec não implementa esses controles.
- Adequação desktop do protótipo além do necessário para mostrar seções, status, histórico e download.

## Decisões já fechadas

| Decisão | Escolha |
| --- | --- |
| Onde o código mora | NestJS em `back-end`, Next.js em `front-end` |
| Quem usa | Pessoa autenticada com cadastro já persistido. Sem sessão, o cadastro não aparece e a pessoa volta ao login |
| O que a Home mostra | Seções empresa, endereço, representante, banco e documentos da última confirmação; status de envio; histórico de envios |
| Fonte dos dados | Só o persistido na última confirmação bem-sucedida. Status e histórico são independentes do conteúdo do cadastro: o cadastro pode existir sem nenhum envio |
| Rota do agregado | `GET /v1/registrations/me`, `Authorization: Bearer`. Com cadastro: **200**, objeto Cadastro. Sem cadastro: **404**, `error.code = not_found`, `error.message = Cadastro não encontrado.` (já da 003). Não altera dados |
| Objeto Cadastro no **200** | Mesmo contrato do **201** do `POST`: `id`, `truth_declared_at`, `created_at`, `updated_at`, `email_send_status`, `company`, `address`, `legal_representative` (com `photo`), `bank_account`, `documents` nesta ordem: `cnpj_card`, `company_address_proof`, `legal_rep_id`, `bank_proof` |
| Status de envio | Derivado de `email_sends`, não é coluna. `email_send_status.state = not_sent` e `last_sent_at = null` sem linhas; `state = sent` e `last_sent_at` = maior `sent_at` com uma ou mais linhas |
| Texto de status na Home | Sem envio: “Cadastro ainda não enviado”. Com envio: informação de atualização/envio a partir de `last_sent_at` |
| Histórico | `GET /v1/registrations/me/email-sends` → **200** com `email_sends` (array). Ordenado por `sent_at` decrescente. Cada item: `id`, `sent_at`, `recipient`. Só envios bem-sucedidos; falha de envio não gera linha |
| Histórico vazio | **200** com `email_sends: []`. Na Home, estado explícito “Nenhum envio realizado.” Isso é diferente de sem cadastro |
| Sem cadastro na lista de envios | `GET /v1/registrations/me/email-sends` → **404**, `error.code = not_found`, `error.message = Cadastro não encontrado.` |
| Download | `GET /v1/files/{id}`, `Authorization: Bearer`. Path `id` = `files.id` do `download_path`. **200** corpo binário; `Content-Type` = `mime_type`; `Content-Disposition` = `attachment; filename="<original_filename>"`; `Content-Length` = `size_bytes`. `storage_key` não aparece |
| Arquivo de outro usuário ou inexistente | Mesmo **404**, `error.code = not_found`, `error.message = Arquivo não encontrado.` |
| `id` de arquivo mal formado | **400**, `error.code = validation_error`, `error.message = Há campos inválidos.` |
| O que não sai no JSON | `password_hash`, senha em claro, `storage_key` e os ids de `company_profiles`, `company_addresses`, `legal_representatives`, `bank_accounts` e `registration_documents`. Entram `registrations.id` e `files.id`. `download_path` é `/v1/files/{id}` |
| Sessão ausente ou expirada | Nas três rotas: **401**, `error.code = unauthenticated`, `error.message = Sessão ausente ou expirada.` `error.fields` ausente. Na Home, a tela aberta é a de login |
| Ordem do status | 1. sessão **401**; 2. sem cadastro em `/me` ou em `.../email-sends` **404**; arquivo inexistente ou de outro usuário **404**; 3. `id` de arquivo inválido **400** |
| Conta | Já existe. Esta spec não cria linha em `users` nem grava cadastro novo |

## Decisões em aberto

Nenhuma.

O prazo do token não está publicado. O efeito já está fechado: sessão ausente ou tratada como expirada devolve a pessoa ao login, com **401** `unauthenticated` na rota autenticada. Os cenários abaixo não usam uma duração.

A mensagem de `error.fields` para `id` de arquivo que não é UUID não está publicada além do **400** `validation_error` com `error.message = Há campos inválidos.` Os cenários usam só isso.

O formato exato da frase de status quando já houve envio (“atualizado em…”) não está fechado além de informar o envio a partir de `last_sent_at`. Os cenários exigem que o status reflita `sent` e o instante `last_sent_at`, sem fixar a gramática completa da frase.

## Cenários de aceite

Cada cenário usa só o próprio Dado. A pessoa, quando o cenário de tela a cita, já está autenticada com o token do login, salvo quando o Dado diz que não há sessão. A conta desse token é `users.email = convidado@exemplo.com`, já existente.

**Cadastro de exemplo.** Onde o Dado fala em cadastro gravado para essa conta, o agregado é o da última confirmação com os mesmos valores publicados no objeto Cadastro de `docs/documentacao-endpoints.md` (Padaria Exemplo / Maria Souza), inclusive os cinco `files.id` e `download_path` do exemplo, salvo quando o Dado altera status de envio ou fala de outra conta.

**Sem envio.** Zero linhas em `email_sends` para esse `registration_id`. No objeto Cadastro, `email_send_status.state` é `not_sent` e `last_sent_at` é `null`.

**Com envio.** Uma ou mais linhas em `email_sends`; `email_send_status.state` é `sent` e `last_sent_at` é o maior `sent_at`.

### Cenário 1 — Home com cadastro mostra as seções salvas

- Dado: a conta com o cadastro de exemplo gravado, sem envio, e o token dessa conta.
- Quando: a pessoa autenticada abre a Home.
- Então: a tela é a Home com cadastro. Aparecem as seções empresa, endereço, representante, banco e documentos com os dados da última confirmação (razão `Padaria Exemplo Ltda`, CNPJ `11222333000181`, endereço na Avenida Paulista, representante `Maria Souza`, banco `Banco do Brasil`, quatro documentos).
- E: a Home vazia, a checklist e **Iniciar cadastro** não são a tela aberta. O cliente chama `GET /v1/registrations/me` com `Authorization: Bearer` e recebe **200**.

### Cenário 2 — Status ainda não enviado e histórico vazio explícito

- Dado: a Home do cenário 1 (cadastro gravado, sem linhas em `email_sends`).
- Quando: a Home com cadastro está aberta.
- Então: o status de envio mostra “Cadastro ainda não enviado”.
- E: o histórico aparece de forma explícita com “Nenhum envio realizado.”
- E: o cliente chama `GET /v1/registrations/me/email-sends` com `Authorization: Bearer` e a resposta é **200** com `email_sends` igual a `[]`.

### Cenário 3 — Status e histórico com envio registrado

- Dado: a conta com o cadastro de exemplo e uma linha em `email_sends` com `sent_at` `2026-11-21T15:30:00Z` e `recipient` `equipe@zello.example`.
- Quando: a pessoa autenticada abre a Home.
- Então: `GET /v1/registrations/me` responde **200** com `email_send_status.state` `sent` e `email_send_status.last_sent_at` `2026-11-21T15:30:00Z`. A Home indica o status de envio com esse instante.
- E: `GET /v1/registrations/me/email-sends` responde **200** com um item em `email_sends`: `sent_at` `2026-11-21T15:30:00Z`, `recipient` `equipe@zello.example`, `id` UUID não vazio. A Home lista esse envio. “Nenhum envio realizado.” não é o estado mostrado.

### Cenário 4 — Histórico ordenado do mais recente para o mais antigo

- Dado: a conta com o cadastro de exemplo e duas linhas em `email_sends`: `sent_at` `2026-11-20T10:00:00Z` e `sent_at` `2026-11-21T15:30:00Z`.
- Quando: `GET /v1/registrations/me/email-sends` com `Authorization: Bearer` do token dessa conta.
- Então: **200**. `email_sends` tem dois itens; o primeiro tem `sent_at` `2026-11-21T15:30:00Z` e o segundo `2026-11-20T10:00:00Z`.
- E: no mesmo arranjo, `GET /v1/registrations/me` tem `email_send_status.last_sent_at` `2026-11-21T15:30:00Z`.

### Cenário 5 — Download do próprio arquivo

- Dado: a conta com o cadastro de exemplo e o token. O `documents[0].file` é o Cartão CNPJ do exemplo (`id` `11111111-2222-4333-8444-555555555552`, `mime_type` `application/pdf`, `original_filename` `cartao-cnpj.pdf`, `size_bytes` `184320`).
- Quando: `GET /v1/files/11111111-2222-4333-8444-555555555552` com `Authorization: Bearer` desse token.
- Então: **200**. `Content-Type` é `application/pdf`. `Content-Disposition` é `attachment; filename="cartao-cnpj.pdf"`. `Content-Length` é `184320`. O corpo são os bytes desse arquivo. O corpo e os cabeçalhos não trazem `storage_key`.

### Cenário 6 — Arquivo de outro usuário não é baixado

- Dado: a conta `convidado@exemplo.com` com o cadastro de exemplo e o token dela. Outra conta tem um arquivo com `id` `aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee` que não pertence a `convidado@exemplo.com`.
- Quando: `GET /v1/files/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee` com `Authorization: Bearer` do token de `convidado@exemplo.com`.
- Então: **404**. `error.code` é `not_found`, `error.message` é `Arquivo não encontrado.`, e `error.fields` está ausente. O corpo não é o binário do arquivo.
- E: o mesmo status, o mesmo `error.code` e a mesma `error.message` ocorrem quando o `id` não existe em `files`.

### Cenário 7 — Sem cadastro, a Home continua vazia

- Dado: a conta sem linha em `registrations` e o token dessa conta.
- Quando: a pessoa autenticada abre a Home.
- Então: a tela é a Home vazia (“Você ainda não tem um cadastro salvo”). A Home com seções, status de envio e histórico não é a tela aberta.
- E: `GET /v1/registrations/me` responde **404**, `error.code` `not_found`, `error.message` `Cadastro não encontrado.`

### Cenário 8 — Sem sessão, o cadastro salvo não aparece

- Dado: a conta com o cadastro de exemplo e nenhum token guardado.
- Quando: a pessoa abre o Confere e tenta chegar à Home com cadastro.
- Então: a tela aberta é a de login. A Home com cadastro não abre.

### Cenário 9 — GET do cadastro com sucesso

- Dado: a conta com o cadastro de exemplo, sem envio, e o token.
- Quando: `GET /v1/registrations/me` com `Authorization: Bearer` desse token.
- Então: **200**. O JSON é o objeto Cadastro: `id` UUID não vazio; `truth_declared_at`, `created_at` e `updated_at` em ISO-8601 com sufixo `Z`; `email_send_status.state` `not_sent` e `email_send_status.last_sent_at` `null`.
- E: `company`, `address`, `legal_representative` (com `photo` e `download_path` `/v1/files/{id}`), `bank_account` e `documents` (quatro itens na ordem `cnpj_card`, `company_address_proof`, `legal_rep_id`, `bank_proof`) refletem o persistido.
- E: o corpo não traz senha, `password_hash`, `storage_key` nem id de `company_profiles`, `company_addresses`, `legal_representatives`, `bank_accounts` ou `registration_documents`. Nada é alterado no cadastro nem em `email_sends`.

### Cenário 10 — GET do cadastro sem sessão

- Dado: a conta com o cadastro de exemplo.
- Quando: `GET /v1/registrations/me` sem `Authorization`, e de novo com `Authorization` inválido.
- Então: nos dois pedidos, **401**, `error.code` `unauthenticated`, `error.message` `Sessão ausente ou expirada.`, e `error.fields` ausente. Não há **200**.

### Cenário 11 — GET do histórico sem cadastro

- Dado: a conta sem linha em `registrations` e o token.
- Quando: `GET /v1/registrations/me/email-sends` com `Authorization: Bearer` desse token.
- Então: **404**, `error.code` `not_found`, `error.message` `Cadastro não encontrado.`, e `error.fields` ausente. A resposta não é **200** com `[]`.

### Cenário 12 — GET do histórico sem sessão

- Dado: a conta com o cadastro de exemplo.
- Quando: `GET /v1/registrations/me/email-sends` sem `Authorization`, e de novo com `Authorization` inválido.
- Então: nos dois pedidos, **401**, `error.code` `unauthenticated`, `error.message` `Sessão ausente ou expirada.`, e `error.fields` ausente.

### Cenário 13 — GET do arquivo sem sessão ou com id inválido

- Dado: a conta com o cadastro de exemplo e o `id` de arquivo `11111111-2222-4333-8444-555555555552` pertencente a ela.
- Quando: `GET /v1/files/11111111-2222-4333-8444-555555555552` sem `Authorization`, e de novo com `Authorization` inválido.
- Então: nos dois pedidos, **401**, `error.code` `unauthenticated`, `error.message` `Sessão ausente ou expirada.`, e `error.fields` ausente. O binário não é devolvido.
- E: `GET /v1/files/nao-e-uuid` com `Authorization: Bearer` do token dessa conta responde **400**, `error.code` `validation_error`, `error.message` `Há campos inválidos.` O binário não é devolvido.

### Cenário 14 — Sessão perdida na Home com cadastro

- Dado: a pessoa na Home com cadastro do cenário 1. O token passa a ser tratado como sessão ausente.
- Quando: ela segue na Home (nova leitura do cadastro, do histórico ou de um arquivo).
- Então: a tela aberta é a de login. O cadastro salvo deixa de ser exibido.

## Definição de pronto

Os quatorze cenários passaram: a Home com cadastro no Next.js e `GET /v1/registrations/me` (**200**), `GET /v1/files/{id}` e `GET /v1/registrations/me/email-sends` no NestJS. Nenhum item de fora de escopo foi implementado.
