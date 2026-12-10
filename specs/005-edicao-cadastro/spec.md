# Spec 005 — Implementar a edição do cadastro

- Task: https://app.clickup.com/t/86e42nn6n
- Objetivo: O cadastro salvo só muda depois de uma nova declaração na revisão; arquivo omitido permanece; `email_sends` continua intacto.
- Fontes: `specs/constitution.md` (arquivo ausente no repositório; nenhuma regra de constituição entrou nesta spec), `docs/prd.md`, `docs/documento-requisitos.md`, `docs/documentacao-endpoints.md`, `docs/modelo-banco.md`, `docs/mapeamento-fluxos-prototipo.md`, `specs/003-primeiro-cadastro/spec.md` (fronteira: `POST`, wizard e primeiro salvamento), `specs/004-consulta-cadastro-salvo/spec.md` (fronteira: consulta Home; botões de editar ficaram de fora), descrição da task [Implementar a edição do cadastro](https://app.clickup.com/t/86e42nn6n)

## Dentro do escopo

No Next.js (`front-end`), a partir da Home com cadastro:

- **Atualizar dados** reabre o preenchimento para percorrer/atualizar o cadastro inteiro (mesmas etapas de R03).
- **Editar** por seção (empresa, endereço, representante, banco ou documentos) abre a etapa correspondente.
- Em ambos os caminhos, o cliente reúne o agregado (seção alterada mais o restante já conhecido), segue até a revisão (mesma de R04), exige a declaração marcada e só então confirma.
- Sair sem confirmar (incluindo **Voltar ao painel** ou fechar o fluxo sem confirmar) não chama a API; o cadastro anterior permanece.
- Declaração ausente na revisão não persiste a edição.
- Após sucesso, a tela aberta é de novo a Home com cadastro, refletindo o que foi confirmado.

No NestJS (`back-end`):

- `PUT /v1/registrations/me` (R06), `multipart/form-data`, com `Authorization: Bearer` e `truth_declared` na string `true`.
- Requisição válida substitui empresa, endereço, representante e banco por inteiro (mesmas partes de texto do `POST /v1/registrations`).
- Arquivo omitido mantém o binário e os metadados daquele slot. Arquivo enviado substitui o slot; o arquivo anterior deixa de ser baixável (metadado e binário antigos removidos).
- `truth_declared_at` e `updated_at` avançam para o instante desta confirmação. `created_at` permanece o da primeira gravação. As linhas de `email_sends` não são apagadas.
- Validações de campo e arquivo são as de R03, com arquivos opcionais neste `PUT`. Declaração diferente de `true` responde **400** e o salvo permanece.
- Respostas: **200** (objeto Cadastro já substituído), **400**, **401**, **404**, **409**, **500** — nos casos de falha o cadastro salvo não é substituído.

## Fora do escopo

- Login, criação de conta, recuperação de senha, logout e renovação de token. A task [Implementar o login do usuário convidado](https://app.clickup.com/t/86e42nn7w) permanece como está.
- Wizard, `POST /v1/registrations`, `GET /v1/postal-codes/{postal_code}` e o **404** de `GET /v1/registrations/me` no estado sem cadastro. A task [Implementar o primeiro cadastro até salvar](https://app.clickup.com/t/86e42nn6k) permanece como está; esta spec reusa as etapas e a revisão já entregues, sem redesenhar o primeiro `POST`.
- O **200** de `GET /v1/registrations/me`, `GET /v1/files/{id}` e `GET /v1/registrations/me/email-sends`, e a Home com seções, status e histórico. A task [Implementar a consulta do cadastro salvo](https://app.clickup.com/t/86e42nn6m) permanece como está; esta spec só acrescenta **Atualizar dados** e **Editar** por seção a partir dessa Home.
- Schema, migration e qualquer tabela nova. O DDL permanece o da spec 001.
- `DELETE /v1/registrations/me` (R07) e `POST /v1/registrations/me/email-sends` (R08). Controles de **Excluir tudo** e **Enviar por e-mail**.
- Adequação desktop do protótipo além do necessário para o fluxo de edição/atualização até a Home com cadastro.

## Decisões já fechadas

| Decisão | Escolha |
| --- | --- |
| Onde o código mora | NestJS em `back-end`, Next.js em `front-end` |
| Quem usa | Pessoa autenticada com cadastro já persistido. Sem sessão, a edição não aplica e a pessoa volta ao login. Sem cadastro salvo, a edição não está disponível |
| Acionamentos na Home | **Atualizar dados** (cadastro inteiro) e **Editar** por seção (empresa, endereço, representante, banco, documentos) |
| Mesmas etapas e revisão | Edição por seção e atualização completa reutilizam as etapas/validações de R03 e a revisão com declaração de R04 |
| Quando persiste | Só após confirmação na revisão com declaração marcada. Alterações no cliente até lá não substituem o salvo |
| Rota | `PUT /v1/registrations/me`, `Content-Type: multipart/form-data`, `Authorization: Bearer` |
| Corpo de texto | Mesmas partes do `POST /v1/registrations`. Requisição válida substitui empresa, endereço, representante e banco por inteiro |
| Arquivos no PUT | `legal_representative.photo`, `documents.cnpj_card`, `documents.company_address_proof`, `documents.legal_rep_id`, `documents.bank_proof` são opcionais. Omitidos mantêm o slot; enviados substituem e o anterior deixa de ser baixável |
| Declaração | `truth_declared` é a string `true`. Outro valor → **400** e o salvo permanece |
| Opcionais vazios | Campo opcional ausente ou vazio (`trade_name`, `website`, `complement`, par de PIX) grava `null` e apaga o valor anterior |
| Sucesso | **200** com o objeto Cadastro já substituído. `created_at` é o da primeira gravação. `updated_at` e `truth_declared_at` são deste `PUT`. `email_send_status` continua derivado de `email_sends`, que esta rota não apaga |
| Objeto Cadastro no **200** | Mesmo contrato do `GET`/`POST`: `id`, `truth_declared_at`, `created_at`, `updated_at`, `email_send_status`, `company`, `address`, `legal_representative` (com `photo`), `bank_account`, `documents` na ordem `cnpj_card`, `company_address_proof`, `legal_rep_id`, `bank_proof` |
| Histórico | Linhas de `email_sends` permanecem; edição não remove envios já registrados |
| Troca de arquivo no banco | Ao trocar `photo_file_id` / `file_id`, a aplicação apaga o `files` antigo e o binário no storage |
| Validação | Mesmas regras de campo e arquivo do `POST`, com arquivos opcionais. **400** `validation_error`, `error.message = Há campos inválidos.`; o cadastro anterior permanece. Um arquivo inválido no pedido responde **400** e nada muda |
| Sessão ausente ou expirada | **401**, `error.code = unauthenticated`, `error.message = Sessão ausente ou expirada.`, `error.fields` ausente |
| Sem cadastro | **404**, `error.code = not_found`, `error.message = Cadastro não encontrado.`, antes de ler o corpo |
| CNPJ/CPF deste cadastro | Continuam válidos no `PUT`. Conflito só com outro cadastro: **409** `cnpj_conflict`, `cpf_conflict` ou `identifier_conflict`; o salvo permanece |
| Falha ao substituir | **500**, `error.code = persist_failed`, `error.message = Não foi possível salvar o cadastro.` Cadastro salvo, arquivos e histórico permanecem os de antes da chamada |
| Ordem do status | 1. sessão **401**; 2. sem cadastro em `/me` **404**, antes do corpo; 3. validação **400**; 4. CNPJ ou CPF de outro cadastro **409**; 5. falha ao persistir **500** |
| O que não sai no JSON | `password_hash`, senha em claro, `storage_key` e os ids de `company_profiles`, `company_addresses`, `legal_representatives`, `bank_accounts` e `registration_documents`. Entram `registrations.id` e `files.id`. `download_path` é `/v1/files/{id}` |
| Conta | Já existe. Esta spec não cria linha em `users` nem o primeiro cadastro |

## Decisões em aberto

Nenhuma.

O prazo do token não está publicado. O efeito já está fechado: sessão ausente ou tratada como expirada devolve a pessoa ao login, com **401** `unauthenticated` na rota autenticada. Os cenários abaixo não usam uma duração.

A frase completa da declaração e os percentuais aproximados do mapeamento não entram nos cenários; entra a declaração marcada ou não (`truth_declared=true`) e o “N de 6” já da spec 003.

Qual etapa exata o formulário abre primeiro em **Atualizar dados** (empresa vs. revisão) não está publicada além de “reabre o preenchimento” / “percorre as etapas até a revisão”. Os cenários exigem que o fluxo chegue à revisão com declaração e ao `PUT`, sem fixar a primeira tela do caminho completo.

## Cenários de aceite

Cada cenário usa só o próprio Dado. A pessoa, quando o cenário de tela a cita, já está autenticada com o token do login, salvo quando o Dado diz que não há sessão. A conta desse token é `users.email = convidado@exemplo.com`, já existente, com cadastro gravado, salvo quando o Dado remove essa linha ou fala de outra conta.

**Cadastro de exemplo.** Onde o Dado fala em cadastro gravado para essa conta, o agregado é o da última confirmação com os mesmos valores publicados no objeto Cadastro de `docs/documentacao-endpoints.md` (Padaria Exemplo / Maria Souza), inclusive os cinco `files.id` e `download_path` do exemplo, salvo quando o Dado altera textos, arquivos, status de envio ou fala de outra conta.

**Com envio.** Uma linha em `email_sends` com `sent_at` `2026-11-21T15:30:00Z` e `recipient` `equipe@zello.example`, salvo quando o Dado diz o contrário.

### Cenário 1 — Atualização completa substitui o salvo após nova declaração

- Dado: a conta com o cadastro de exemplo, com envio, e o token. Na Home com cadastro.
- Quando: a pessoa toca em **Atualizar dados**, percorre o preenchimento alterando `company.legal_name` para `Padaria Exemplo Atualizada Ltda`, chega à revisão, marca a declaração e confirma.
- Então: o cliente chama `PUT /v1/registrations/me` com `Authorization: Bearer`, `multipart/form-data` e `truth_declared=true`. A resposta é **200**.
- E: o JSON tem `company.legal_name` `Padaria Exemplo Atualizada Ltda`; `updated_at` e `truth_declared_at` são o instante deste `PUT` (ISO-8601 com sufixo `Z`); `created_at` continua o da primeira gravação.
- E: a tela aberta é a Home com cadastro refletindo a razão atualizada.

### Cenário 2 — Edição por seção substitui o salvo após nova declaração

- Dado: a conta com o cadastro de exemplo, com envio, e o token. Na Home com cadastro.
- Quando: a pessoa toca em **Editar** na seção empresa, altera `company.phone` para `11999998888`, segue para a revisão (com o restante do agregado já conhecido), marca a declaração e confirma.
- Então: o cliente chama `PUT /v1/registrations/me` com o agregado reunido e `truth_declared=true`. A resposta é **200** com `company.phone` `11999998888`.
- E: as demais seções do **200** continuam as do cadastro de exemplo (salvo normalização já do contrato). A tela aberta é a Home com cadastro.

### Cenário 3 — Sair sem confirmar não chama a API

- Dado: a conta com o cadastro de exemplo e o token. Na Home com cadastro. A pessoa abriu **Atualizar dados** ou **Editar** seção e alterou dados no cliente.
- Quando: ela sai do fluxo sem confirmar na revisão (por exemplo **Voltar ao painel**).
- Então: nenhum `PUT /v1/registrations/me` é enviado.
- E: `GET /v1/registrations/me` continua **200** com os dados do cadastro de exemplo inalterados. A tela aberta é a Home com cadastro anterior.

### Cenário 4 — Declaração ausente não persiste a edição

- Dado: a conta com o cadastro de exemplo e o token. A pessoa está na revisão de uma edição/atualização com campos válidos e a declaração desmarcada.
- Quando: ela tenta confirmar sem marcar a declaração; e, em pedido separado, `PUT /v1/registrations/me` com `truth_declared` diferente de `true` (ausente, `false` ou outro valor) e o restante válido.
- Então: na tela, a confirmação não conclui o salvamento enquanto a declaração não estiver marcada.
- E: no `PUT`, a resposta é **400**, `error.code` `validation_error`, `error.message` `Há campos inválidos.`, e `error.fields` inclui `truth_declared` com `A declaração de veracidade é obrigatória.`
- E: o cadastro salvo permanece o de exemplo; `updated_at` e `truth_declared_at` não avançam para este pedido.

### Cenário 5 — Arquivo omitido permanece; arquivo enviado substitui

- Dado: a conta com o cadastro de exemplo e o token. O `documents[0]` é o Cartão CNPJ do exemplo (`id` `11111111-2222-4333-8444-555555555552`, `original_filename` `cartao-cnpj.pdf`).
- Quando: `PUT /v1/registrations/me` com `Authorization: Bearer`, textos válidos do agregado, `truth_declared=true`, parte `documents.cnpj_card` com um PDF válido novo (`cartao-cnpj-atualizado.pdf`, entre 1 e 10.485.760 bytes), e sem as partes `legal_representative.photo`, `documents.company_address_proof`, `documents.legal_rep_id` e `documents.bank_proof`.
- Então: **200**. Em `documents`, o item `cnpj_card` tem novo `file.id` (diferente de `11111111-2222-4333-8444-555555555552`), `original_filename` `cartao-cnpj-atualizado.pdf` e `download_path` `/v1/files/{novo_id}`.
- E: foto e os outros três documentos mantêm os `files.id` do exemplo.
- E: `GET /v1/files/11111111-2222-4333-8444-555555555552` com o mesmo token responde **404**, `error.code` `not_found`, `error.message` `Arquivo não encontrado.`

### Cenário 6 — Histórico de envios permanece após edição

- Dado: a conta com o cadastro de exemplo, com a linha de envio do Dado comum, e o token.
- Quando: `PUT /v1/registrations/me` válido com `truth_declared=true` (textos do exemplo, arquivos omitidos).
- Então: **200**. `email_send_status.state` é `sent` e `email_send_status.last_sent_at` é `2026-11-21T15:30:00Z`.
- E: `GET /v1/registrations/me/email-sends` responde **200** com o mesmo envio (`sent_at` `2026-11-21T15:30:00Z`, `recipient` `equipe@zello.example`). Nenhuma linha de `email_sends` foi removida.

### Cenário 7 — PUT sem sessão

- Dado: a conta com o cadastro de exemplo.
- Quando: `PUT /v1/registrations/me` sem `Authorization`, e de novo com `Authorization` inválido, ambos com corpo válido e `truth_declared=true`.
- Então: nos dois pedidos, **401**, `error.code` `unauthenticated`, `error.message` `Sessão ausente ou expirada.`, e `error.fields` ausente. Não há **200**.
- E: o cadastro de exemplo permanece inalterado.

### Cenário 8 — PUT sem cadastro

- Dado: a conta sem linha em `registrations` e o token dessa conta.
- Quando: `PUT /v1/registrations/me` com `Authorization: Bearer`, corpo válido e `truth_declared=true`.
- Então: **404**, `error.code` `not_found`, `error.message` `Cadastro não encontrado.`, e `error.fields` ausente. Não nasce cadastro por este `PUT`.

### Cenário 9 — PUT inválido não substitui o salvo

- Dado: a conta com o cadastro de exemplo e o token. `company.legal_name` salvo é `Padaria Exemplo Ltda`.
- Quando: `PUT /v1/registrations/me` com `Authorization: Bearer`, `truth_declared=true`, `company.legal_name` vazio (ou omitido) e o restante do agregado válido; arquivos omitidos.
- Então: **400**, `error.code` `validation_error`, `error.message` `Há campos inválidos.`, e `error.fields` inclui `company.legal_name` com `Campo obrigatório.`
- E: `GET /v1/registrations/me` continua **200** com `company.legal_name` `Padaria Exemplo Ltda`. `updated_at` e `truth_declared_at` não avançam para este pedido.

### Cenário 10 — CNPJ ou CPF deste cadastro são válidos; de outro cadastro conflita

- Dado: a conta com o cadastro de exemplo (CNPJ `11222333000181`, CPF `52998224725`) e o token. Outra conta tem cadastro com CNPJ `33444555000199`.
- Quando: `PUT /v1/registrations/me` válido reenviando o próprio CNPJ `11222333000181` e o próprio CPF `52998224725`, arquivos omitidos, `truth_declared=true`.
- Então: **200**. O salvo é substituído com esses identificadores; não há **409**.
- E: no mesmo arranjo de contas, um `PUT` com `company.cnpj` `33444555000199` (do outro cadastro), restante válido e `truth_declared=true`, responde **409**, `error.code` `cnpj_conflict`, `error.message` `Este CNPJ já está vinculado a outro cadastro.`, e `error.fields` aponta `company.cnpj`. O cadastro de `convidado@exemplo.com` permanece com CNPJ `11222333000181`.

### Cenário 11 — Falha ao persistir não substitui o salvo

- Dado: a conta com o cadastro de exemplo e o token. A gravação do `PUT` falha depois da validação (persistência não conclui).
- Quando: `PUT /v1/registrations/me` com corpo válido e `truth_declared=true`.
- Então: **500**, `error.code` `persist_failed`, `error.message` `Não foi possível salvar o cadastro.`
- E: o cadastro salvo, os arquivos e o histórico permanecem os de antes da chamada. Não há estado parcial visível no `GET /v1/registrations/me`.

### Cenário 12 — Sem sessão na Home, a edição não aplica

- Dado: a conta com o cadastro de exemplo e nenhum token guardado.
- Quando: a pessoa abre o Confere e tenta chegar à Home com cadastro para acionar **Atualizar dados** ou **Editar**.
- Então: a tela aberta é a de login. A edição não aplica; nenhum `PUT /v1/registrations/me` é enviado.

## Definição de pronto

Os doze cenários passaram: **Atualizar dados** e **Editar** por seção no Next.js até a revisão com declaração, e `PUT /v1/registrations/me` no NestJS (**200**/**400**/**401**/**404**/**409**/**500**). Nenhum item de fora de escopo foi implementado.
