# Spec 001 — Criar as tabelas da v1 no PostgreSQL

- Task: Criar as tabelas da v1 no PostgreSQL
- Objetivo: Um PostgreSQL vazio passa a conter o schema da v1 produzido pelo DDL de `docs/modelo-banco.md`.
- Fontes: `docs/modelo-banco.md`, `docs/documento-requisitos.md`, `docs/prd.md`

## Dentro do escopo

Schema da v1 aplicado num PostgreSQL vazio, versão 13 ou superior, pelo script da seção «DDL PostgreSQL» de `docs/modelo-banco.md` (`BEGIN` até `COMMIT`).

O texto executável é esse script: enums, tabelas, colunas, chaves, CHECKs, índices, função `purge_file_after_ref_delete` e os dois triggers. A tabela «Decisões fixadas» abaixo é cópia do modelo e não substitui o script.

## Fora do escopo

- Endpoints
- Seed de usuários
- Upload de arquivo
- Escolha de ORM
- Entidades TypeScript

O binário do arquivo fica fora do banco. Formato de e-mail, CNPJ, CPF e CEP, tipos PDF/JPG/PNG, teto de 10 MB e a exigência de gravar as quatro linhas de documento antes da confirmação permanecem regra de aplicação, como o modelo já marca, e não entram como restrição nova.

## Decisões já fechadas

| Decisão | Escolha |
| --- | --- |
| SGBD | PostgreSQL |
| Chaves primárias | `UUID` |
| Timestamps | `TIMESTAMPTZ` |
| Nomes | tabelas no plural, colunas em `snake_case` |
| Persistência | só cadastro **confirmado** (R04); sem tabela de rascunho na v1 |
| Cardinalidade | 1 cadastro salvo por usuário (`registrations.user_id` UNIQUE) |
| Exclusão (R07) | hard delete; cadastro + arquivos + histórico de envios em `ON DELETE CASCADE` |
| Arquivos | metadados em `files`; binário fora do banco (`storage_key`) |

## Decisões em aberto

Nenhuma.

As premissas em aberto do PRD não impedem aplicar este DDL. Não há tabela de sessão no script. `email_sends.recipient` já é `TEXT`, sem endereço fixo. O seed de usuários e as rotas estão fora do escopo. O PRD aponta `docs/modelo-banco.md` como a persistência já decidida.

## Cenários de aceite

O cenário 1 aplica o script num banco vazio. Os demais rodam nesse schema. Cada um usa só as linhas do próprio Dado. Falha esperada é o `SQLSTATE` indicado, sem linha nova.

### Cenário 1 — Script no banco vazio

- Dado: PostgreSQL 13 ou superior, sem tipos, tabelas, funções nem triggers deste schema.
- Quando: o script entre `BEGIN` e `COMMIT` da seção «DDL PostgreSQL» de `docs/modelo-banco.md` é executado por inteiro.
- Então: a transação conclui. O catálogo do schema corrente contém exatamente as nove tabelas `users`, `files`, `registrations`, `company_profiles`, `company_addresses`, `legal_representatives`, `bank_accounts`, `registration_documents` e `email_sends`.
- E: os enums e os rótulos, nesta ordem, são `account_type` (`checking`, `savings`), `pix_key_type` (`cpf`, `cnpj`, `email`, `phone`, `random`) e `document_type` (`cnpj_card`, `company_address_proof`, `legal_rep_id`, `bank_proof`).
- E: existem a função `purge_file_after_ref_delete`, os triggers `trg_legal_representatives_purge_photo` (em `legal_representatives`) e `trg_registration_documents_purge_file` (em `registration_documents`), e os índices `idx_registration_documents_registration_id` e `idx_email_sends_registration_id_sent_at`. O índice de `email_sends` é `(registration_id, sent_at DESC)`.
- E: as colunas, os tipos, o nulo e o default coincidem com o script:

| Tabela | Coluna | Tipo | Nulo | Default no script |
| --- | --- | --- | --- | --- |
| `users` | `id` | `UUID` | não | `gen_random_uuid()` |
| `users` | `email` | `TEXT` | não | — |
| `users` | `password_hash` | `TEXT` | não | — |
| `users` | `created_at` | `TIMESTAMPTZ` | não | `now()` |
| `users` | `updated_at` | `TIMESTAMPTZ` | não | `now()` |
| `files` | `id` | `UUID` | não | `gen_random_uuid()` |
| `files` | `storage_key` | `TEXT` | não | — |
| `files` | `mime_type` | `TEXT` | não | — |
| `files` | `size_bytes` | `BIGINT` | não | — |
| `files` | `original_filename` | `TEXT` | não | — |
| `files` | `created_at` | `TIMESTAMPTZ` | não | `now()` |
| `files` | `updated_at` | `TIMESTAMPTZ` | não | `now()` |
| `registrations` | `id` | `UUID` | não | `gen_random_uuid()` |
| `registrations` | `user_id` | `UUID` | não | — |
| `registrations` | `truth_declared_at` | `TIMESTAMPTZ` | não | — |
| `registrations` | `created_at` | `TIMESTAMPTZ` | não | `now()` |
| `registrations` | `updated_at` | `TIMESTAMPTZ` | não | `now()` |
| `company_profiles` | `id` | `UUID` | não | `gen_random_uuid()` |
| `company_profiles` | `registration_id` | `UUID` | não | — |
| `company_profiles` | `cnpj` | `TEXT` | não | — |
| `company_profiles` | `legal_name` | `TEXT` | não | — |
| `company_profiles` | `trade_name` | `TEXT` | sim | — |
| `company_profiles` | `opening_date` | `DATE` | não | — |
| `company_profiles` | `email` | `TEXT` | não | — |
| `company_profiles` | `phone` | `TEXT` | não | — |
| `company_profiles` | `website` | `TEXT` | sim | — |
| `company_profiles` | `created_at` | `TIMESTAMPTZ` | não | `now()` |
| `company_profiles` | `updated_at` | `TIMESTAMPTZ` | não | `now()` |
| `company_addresses` | `id` | `UUID` | não | `gen_random_uuid()` |
| `company_addresses` | `registration_id` | `UUID` | não | — |
| `company_addresses` | `postal_code` | `TEXT` | não | — |
| `company_addresses` | `street` | `TEXT` | não | — |
| `company_addresses` | `neighborhood` | `TEXT` | não | — |
| `company_addresses` | `city` | `TEXT` | não | — |
| `company_addresses` | `uf` | `CHAR(2)` | não | — |
| `company_addresses` | `complement` | `TEXT` | sim | — |
| `company_addresses` | `created_at` | `TIMESTAMPTZ` | não | `now()` |
| `company_addresses` | `updated_at` | `TIMESTAMPTZ` | não | `now()` |
| `legal_representatives` | `id` | `UUID` | não | `gen_random_uuid()` |
| `legal_representatives` | `registration_id` | `UUID` | não | — |
| `legal_representatives` | `photo_file_id` | `UUID` | não | — |
| `legal_representatives` | `full_name` | `TEXT` | não | — |
| `legal_representatives` | `cpf` | `TEXT` | não | — |
| `legal_representatives` | `rg` | `TEXT` | não | — |
| `legal_representatives` | `birth_date` | `DATE` | não | — |
| `legal_representatives` | `role` | `TEXT` | não | — |
| `legal_representatives` | `created_at` | `TIMESTAMPTZ` | não | `now()` |
| `legal_representatives` | `updated_at` | `TIMESTAMPTZ` | não | `now()` |
| `bank_accounts` | `id` | `UUID` | não | `gen_random_uuid()` |
| `bank_accounts` | `registration_id` | `UUID` | não | — |
| `bank_accounts` | `bank_name` | `TEXT` | não | — |
| `bank_accounts` | `agency` | `TEXT` | não | — |
| `bank_accounts` | `account_number` | `TEXT` | não | — |
| `bank_accounts` | `account_type` | `account_type` | não | — |
| `bank_accounts` | `pix_key_type` | `pix_key_type` | sim | — |
| `bank_accounts` | `pix_key` | `TEXT` | sim | — |
| `bank_accounts` | `created_at` | `TIMESTAMPTZ` | não | `now()` |
| `bank_accounts` | `updated_at` | `TIMESTAMPTZ` | não | `now()` |
| `registration_documents` | `id` | `UUID` | não | `gen_random_uuid()` |
| `registration_documents` | `registration_id` | `UUID` | não | — |
| `registration_documents` | `document_type` | `document_type` | não | — |
| `registration_documents` | `file_id` | `UUID` | não | — |
| `registration_documents` | `created_at` | `TIMESTAMPTZ` | não | `now()` |
| `registration_documents` | `updated_at` | `TIMESTAMPTZ` | não | `now()` |
| `email_sends` | `id` | `UUID` | não | `gen_random_uuid()` |
| `email_sends` | `registration_id` | `UUID` | não | — |
| `email_sends` | `sent_at` | `TIMESTAMPTZ` | não | — |
| `email_sends` | `recipient` | `TEXT` | não | — |
| `email_sends` | `created_at` | `TIMESTAMPTZ` | não | `now()` |

- E: `email_sends` não tem `updated_at`. Nenhuma tabela tem `deleted_at` nem coluna de status de envio.
- E: as ações de FK são as do script: `registrations_user_id_fkey` RESTRICT; `company_profiles_registration_id_fkey`, `company_addresses_registration_id_fkey`, `legal_representatives_registration_id_fkey`, `bank_accounts_registration_id_fkey`, `registration_documents_registration_id_fkey` e `email_sends_registration_id_fkey` CASCADE; `legal_representatives_photo_file_id_fkey` e `registration_documents_file_id_fkey` RESTRICT.
- E: existem os CHECKs `files_size_bytes_positive` (`size_bytes > 0`), `company_addresses_uf_len` (`char_length(uf) = 2`) e `bank_accounts_pix_pair_chk` (`(pix_key_type IS NULL) = (pix_key IS NULL)`), e as UNIQUE do script: `users_email_key`, `files_storage_key_key`, `registrations_user_id_key`, `company_profiles_registration_id_key`, `company_profiles_cnpj_key`, `company_addresses_registration_id_key`, `legal_representatives_registration_id_key`, `legal_representatives_cpf_key`, `legal_representatives_photo_file_id_key`, `bank_accounts_registration_id_key`, `registration_documents_registration_id_document_type_key` e `registration_documents_file_id_key`.

### Cenário 2 — Conta convidada

- Dado: o schema do cenário 1.
- Quando: inserem-se duas linhas em `users` com o mesmo `email` e `password_hash` não nulo.
- Então: a primeira inserção grava `id`, `created_at` e `updated_at` não nulos. A segunda falha com `23505` (`users_email_key`).
- E: `email` nulo ou `password_hash` nulo falha com `23502`. Qualquer outro texto não nulo em `email` é aceito; o script não declara CHECK de formato.

### Cenário 3 — Um cadastro confirmado por usuário

- Dado: um `users.id` existente, chamado aqui de usuário A, e nenhum outro dado desse usuário.
- Quando: inserem-se duas linhas em `registrations` com o mesmo `user_id` e `truth_declared_at` não nulo.
- Então: a segunda falha com `23505` (`registrations_user_id_key`).
- E: `truth_declared_at` nulo falha com `23502`. `user_id` inexistente falha com `23503` (`registrations_user_id_fkey`).
- E: `DELETE FROM users` desse usuário, enquanto a linha em `registrations` existir, falha com `23001` (`registrations_user_id_fkey`).
- E: a conta sem linha em `registrations` é válida; o script não cria tabela de rascunho.

### Cenário 4 — Empresa, um perfil por cadastro, CNPJ único

- Dado: dois cadastros de dois usuários, sem perfil.
- Quando: cada cadastro recebe uma linha em `company_profiles` com `cnpj`, `legal_name`, `opening_date`, `email` e `phone` preenchidos, e `trade_name` e `website` nulos.
- Então: as duas linhas entram se os CNPJs forem distintos.
- E: segundo perfil no mesmo `registration_id` falha com `23505` (`company_profiles_registration_id_key`). O mesmo `cnpj` no outro cadastro falha com `23505` (`company_profiles_cnpj_key`).
- E: o script não declara CHECK de CNPJ só com dígitos; dois textos não nulos distintos são aceitos.

### Cenário 5 — Endereço, um por cadastro

- Dado: um cadastro sem endereço.
- Quando: insere-se `company_addresses` com `postal_code`, `street`, `neighborhood`, `city` e `uf = 'SP'`, e `complement` nulo.
- Então: a linha entra. Segundo endereço no mesmo `registration_id` falha com `23505` (`company_addresses_registration_id_key`).
- E: `uf` com mais de dois caracteres que não sejam espaço falha com `22001`. O script não declara CHECK de formato de CEP.

### Cenário 6 — Representante, foto e CPF únicos

- Dado: dois cadastros e duas linhas em `files` com `storage_key` distintos, `size_bytes > 0` e os demais campos de `files` preenchidos.
- Quando: cada cadastro recebe um `legal_representatives` com `photo_file_id` apontando para um arquivo distinto e com `cpf` distinto, e `full_name`, `rg`, `birth_date` e `role` preenchidos.
- Então: as duas linhas entram.
- E: `photo_file_id` nulo falha com `23502`. `photo_file_id` inexistente falha com `23503`. O mesmo `photo_file_id` nos dois cadastros falha com `23505` (`legal_representatives_photo_file_id_key`). O mesmo `cpf` falha com `23505` (`legal_representatives_cpf_key`). Segundo representante no mesmo cadastro falha com `23505` (`legal_representatives_registration_id_key`).
- E: o script não declara CHECK de CPF só com dígitos.

### Cenário 7 — Conta bancária e PIX em par

- Dado: dois cadastros sem conta bancária.
- Quando: o primeiro recebe `bank_accounts` com `bank_name`, `agency`, `account_number` e `account_type = 'checking'`, e `pix_key_type` e `pix_key` ambos nulos; o segundo recebe `account_type = 'savings'` e o mesmo par PIX nulo.
- Então: as duas linhas entram. `account_type` fora de `checking` e `savings` falha com `22P02`.
- E: `pix_key_type` e `pix_key` ambos preenchidos, com `pix_key_type` em `cpf`, `cnpj`, `email`, `phone` ou `random`, entra. Só um dos dois preenchido falha com `23514` (`bank_accounts_pix_pair_chk`).
- E: segunda conta no mesmo `registration_id` falha com `23505` (`bank_accounts_registration_id_key`).

### Cenário 8 — Quatro slots de documento

- Dado: um cadastro e cinco linhas em `files` ainda não referenciadas.
- Quando: inserem-se quatro `registration_documents` desse cadastro, uma para cada valor `cnpj_card`, `company_address_proof`, `legal_rep_id` e `bank_proof`, cada uma com `file_id` distinto.
- Então: as quatro linhas entram. O cadastro sem nenhuma linha em `registration_documents` também é aceito pelo banco; o script não exige a contagem 4.
- E: repetir `document_type` no mesmo `registration_id` falha com `23505` (`registration_documents_registration_id_document_type_key`). Reusar o mesmo `file_id` falha com `23505` (`registration_documents_file_id_key`). Valor fora dos quatro rótulos falha com `22P02`.

### Cenário 9 — Metadado de arquivo

- Dado: o schema do cenário 1.
- Quando: inserem-se linhas em `files` com `storage_key`, `mime_type`, `original_filename` e `size_bytes` preenchidos.
- Então: `size_bytes = 1` entra. `size_bytes = 0` ou negativo falha com `23514` (`files_size_bytes_positive`). `storage_key` repetido falha com `23505` (`files_storage_key_key`).
- E: `size_bytes` maior que 10 × 1024 × 1024 entra. Qualquer `mime_type` não nulo entra. O script não declara CHECK de 10 MB nem de PDF/JPG/PNG.

### Cenário 10 — Histórico só cresce por inserção

- Dado: um cadastro e nenhuma linha em `email_sends`.
- Quando: consultam-se os envios desse `registration_id` e, em seguida, inserem-se duas linhas com `sent_at` e `recipient` preenchidos.
- Então: a consulta inicial devolve zero linhas. As duas inserções entram, inclusive com o mesmo `recipient`. `sent_at` nulo ou `recipient` nulo falha com `23502`.
- E: `UPDATE` de `registrations.updated_at` e de uma coluna de `company_profiles` desse cadastro deixa as duas linhas de `email_sends` intactas.

### Cenário 11 — Excluir o cadastro

- Dado: um usuário, um cadastro, perfil, endereço, conta bancária, um arquivo de foto ligado ao representante, quatro arquivos ligados aos quatro `document_type`, e uma linha em `email_sends`.
- Quando: `DELETE FROM registrations` desse cadastro.
- Então: o comando conclui. A linha do usuário permanece. Não restam linhas desse cadastro em `registrations`, `company_profiles`, `company_addresses`, `legal_representatives`, `bank_accounts`, `registration_documents` nem `email_sends`.
- E: as cinco linhas de `files` referenciadas por esse representante e por esses documentos também não permanecem.

### Cenário 12 — Arquivo ainda referenciado não sai por DELETE direto

- Dado: uma linha em `files` referenciada por `legal_representatives.photo_file_id` ou por `registration_documents.file_id`.
- Quando: `DELETE FROM files` desse `id`.
- Então: o comando falha com `23001`. A linha em `files` e a linha que a referencia permanecem.

## Definição de pronto

Os doze cenários passaram, executados com SQL, num PostgreSQL 13 ou superior que começou vazio e recebeu o DDL de `docs/modelo-banco.md` sem mudança de objeto. Nenhum item de fora de escopo foi implementado.
