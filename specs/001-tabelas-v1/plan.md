# Plano 001 — Criar as tabelas da v1 no PostgreSQL

- Spec: specs/001-tabelas-v1/spec.md

## Abordagem

O arquivo versionado é `db/migrations/001-tabelas-v1.sql`, na raiz do repositório. O conteúdo é o bloco `sql` da seção «DDL PostgreSQL» de `docs/modelo-banco.md`, da linha `-- Confere v1 — schema PostgreSQL` até `COMMIT;`, inclusive.

A aplicação é esse arquivo, uma vez, no `psql` da imagem `postgres:18` já definida em `docker-compose.yml`. O serviço `postgres` sobe se ainda não estiver de pé. O arquivo fica no host; o comando envia o conteúdo para `psql` com `ON_ERROR_STOP=1`, conectado a um banco criado vazio para a prova. O arquivo já abre e fecha a própria transação, então o cliente não envolve o script em outra.

A segunda execução, no mesmo banco, encontra `CREATE TYPE account_type` e falha com `42710`. A transação do script desfaz o que essa execução chegou a fazer. Os objetos gravados na primeira execução permanecem. O arquivo não ganha `IF NOT EXISTS`, tabela de controle nem reescrita de trigger.

A igualdade com o documento é um `diff` entre o arquivo e o bloco extraído de `docs/modelo-banco.md`. O diff compara o texto do SQL; fim de linha LF e CRLF não conta como diferença. Qualquer outro desvio reprova.

## Arquivos

| Caminho | Papel |
| --- | --- |
| `db/migrations/001-tabelas-v1.sql` | Único arquivo criado. Cópia do bloco DDL. |

Permanecem intocados: `specs/001-tabelas-v1/spec.md`, `docs/modelo-banco.md`, `docs/documento-requisitos.md`, `docs/prd.md`, `docker-compose.yml`, `.env.example`, `back-end/package.json` e o código em `back-end/src`. Não entram entidade TypeScript, módulo Nest, seed, endpoint nem upload.

## Decisões técnicas

- O SQL mora em `db/migrations/001-tabelas-v1.sql` porque a spec deixa a escolha de ORM fora do escopo e o cenário 1 exige exatamente as nove tabelas. Um runner que crie tabela de histórico de migration acrescentaria um objeto que a spec não lista.
- Quem aplica é o `psql` de `postgres:18` (`docker compose exec`), com usuário `confere`. O cliente do host não faz parte da prova.
- A prova usa o banco `confere_v1_prova`, criado vazio no mesmo servidor e apagado ao fim. O banco persistente `confere` não recebe o script nesta tarefa: o volume `confere_postgres_data` não garante banco vazio, e o cenário 1 exige isso.
- `CREATE DATABASE` e `DROP DATABASE` ficam fora do arquivo SQL. Conectam em `confere` só para criar e remover `confere_v1_prova`.
- A segunda execução é a falha natural do script. Não há versão idempotente.

## Prova

Servidor: `SHOW server_version_num` no `postgres:18` do compose, com valor maior ou igual a `130000`. Cada falha esperada roda numa invocação própria de `psql`, ou num `SAVEPOINT` desfeito em seguida, para um `SQLSTATE` esperado não abortar o resto da sessão. Os dados de cada cenário usam chaves distintas. Ao terminar, `DROP DATABASE confere_v1_prova`.

### Cenário 1 — Script no banco vazio

Aplicar `db/migrations/001-tabelas-v1.sql` em `confere_v1_prova` recém-criado. A saída de `psql` é sucesso.

Em seguida, no schema `public`:

- `information_schema.tables`: exatamente `users`, `files`, `registrations`, `company_profiles`, `company_addresses`, `legal_representatives`, `bank_accounts`, `registration_documents`, `email_sends`.
- `pg_enum`: `account_type` (`checking`, `savings`), `pix_key_type` (`cpf`, `cnpj`, `email`, `phone`, `random`), `document_type` (`cnpj_card`, `company_address_proof`, `legal_rep_id`, `bank_proof`), nessa ordem.
- `pg_proc`: `purge_file_after_ref_delete`. `pg_trigger`: `trg_legal_representatives_purge_photo` em `legal_representatives` e `trg_registration_documents_purge_file` em `registration_documents`.
- `pg_indexes`: `idx_registration_documents_registration_id` e `idx_email_sends_registration_id_sent_at`, este com `registration_id` e `sent_at DESC`.
- `information_schema.columns` confere com a tabela da spec. O catálogo grafa `uuid`, `text`, `timestamp with time zone`, `date`, `bigint`, `character` com tamanho 2 e `USER-DEFINED` com `udt_name` do enum. Isso corresponde a `UUID`, `TEXT`, `TIMESTAMPTZ`, `DATE`, `BIGINT`, `CHAR(2)` e aos enums do script. Default de `id` contém `gen_random_uuid()`; default de timestamp contém `now()`.
- Nenhuma coluna `updated_at` em `email_sends`. Nenhuma coluna `deleted_at`. Nenhuma coluna de status de envio.
- `pg_constraint`: `registrations_user_id_fkey`, `legal_representatives_photo_file_id_fkey` e `registration_documents_file_id_fkey` com `confdeltype = r`; as outras seis FKs nomeadas na spec com `confdeltype = c`.
- CHECKs `files_size_bytes_positive`, `company_addresses_uf_len` e `bank_accounts_pix_pair_chk` com as expressões da spec, e as doze UNIQUE nomeadas na spec.

### Cenário 2 — Conta convidada

Inserir `users` com `password_hash` preenchido. Ler `id`, `created_at` e `updated_at` não nulos. Repetir o mesmo `email` e esperar `23505` (`users_email_key`). Inserir `email` nulo e `password_hash` nulo e esperar `23502` em cada um. Inserir um texto que não é e-mail e esperar sucesso.

### Cenário 3 — Um cadastro confirmado por usuário

Inserir o usuário A. Inserir `registrations` com `truth_declared_at` preenchido. A segunda linha com o mesmo `user_id` espera `23505` (`registrations_user_id_key`). `truth_declared_at` nulo espera `23502`. `user_id` inexistente espera `23503` (`registrations_user_id_fkey`). `DELETE FROM users` desse usuário, com a linha de cadastro presente, espera `23001` (`registrations_user_id_fkey`). Um outro usuário sem linha em `registrations` permanece, e `information_schema.tables` não lista tabela de rascunho.

### Cenário 4 — Empresa, um perfil por cadastro, CNPJ único

Dois usuários, dois cadastros, dois `company_profiles` com CNPJs distintos, `trade_name` e `website` nulos e os demais campos obrigatórios preenchidos. As duas linhas entram. O segundo perfil no mesmo `registration_id` espera `23505` (`company_profiles_registration_id_key`). O mesmo `cnpj` no outro cadastro espera `23505` (`company_profiles_cnpj_key`). Dois CNPJs distintos que não são só dígitos entram.

### Cenário 5 — Endereço, um por cadastro

Um cadastro recebe `company_addresses` com `uf = 'SP'` e `complement` nulo. A linha entra. O segundo endereço no mesmo `registration_id` espera `23505` (`company_addresses_registration_id_key`). `uf` com mais de dois caracteres que não sejam espaço espera `22001`.

### Cenário 6 — Representante, foto e CPF únicos

Dois cadastros e dois `files` com `storage_key` distintos e `size_bytes > 0`. Dois `legal_representatives` com `photo_file_id` e `cpf` distintos entram. `photo_file_id` nulo espera `23502`. `photo_file_id` inexistente espera `23503`. O mesmo `photo_file_id` nos dois cadastros espera `23505` (`legal_representatives_photo_file_id_key`). O mesmo `cpf` espera `23505` (`legal_representatives_cpf_key`). O segundo representante no mesmo cadastro espera `23505` (`legal_representatives_registration_id_key`). Dois CPFs distintos que não são só dígitos entram.

### Cenário 7 — Conta bancária e PIX em par

Dois cadastros. O primeiro recebe `account_type = 'checking'` e PIX nulo nos dois campos. O segundo recebe `account_type = 'savings'` e PIX nulo nos dois campos. As duas linhas entram. Um `account_type` fora desses rótulos espera `22P02`. Para cada rótulo de `pix_key_type` (`cpf`, `cnpj`, `email`, `phone`, `random`), um cadastro com tipo e chave preenchidos entra. Tipo preenchido com chave nula, e chave preenchida com tipo nulo, esperam `23514` (`bank_accounts_pix_pair_chk`). A segunda conta no mesmo `registration_id` espera `23505` (`bank_accounts_registration_id_key`).

### Cenário 8 — Quatro slots de documento

Um cadastro sem documentos é aceito. Cinco `files` ainda não referenciados. Quatro `registration_documents`, uma por rótulo `cnpj_card`, `company_address_proof`, `legal_rep_id` e `bank_proof`, com `file_id` distinto, entram. Repetir o tipo no mesmo cadastro espera `23505` (`registration_documents_registration_id_document_type_key`). Reusar `file_id` espera `23505` (`registration_documents_file_id_key`). Rótulo fora dos quatro espera `22P02`.

### Cenário 9 — Metadado de arquivo

`size_bytes = 1` entra. `size_bytes = 0` e `size_bytes` negativo esperam `23514` (`files_size_bytes_positive`). `storage_key` repetido espera `23505` (`files_storage_key_key`). `size_bytes` maior que 10 × 1024 × 1024 entra. Um `mime_type` diferente de PDF, JPG e PNG entra. `pg_constraint` não tem CHECK de teto de 10 MB nem de lista de mime.

### Cenário 10 — Histórico só cresce por inserção

Um cadastro com `company_profiles` e zero linhas em `email_sends`. A contagem inicial é 0. Duas inserções com `sent_at` e `recipient` preenchidos entram, inclusive com o mesmo `recipient`. `sent_at` nulo e `recipient` nulo esperam `23502`. Depois, `UPDATE` de `registrations.updated_at` e de uma coluna de `company_profiles`. A contagem de `email_sends` desse cadastro continua 2 e os `id` permanecem.

### Cenário 11 — Excluir o cadastro

Montar um usuário, um cadastro, perfil, endereço, conta bancária, um `files` ligado à foto, quatro `files` ligados aos quatro `document_type` e uma linha em `email_sends`. `DELETE FROM registrations` desse `id` conclui. A linha em `users` permanece. A contagem desse cadastro em `registrations`, `company_profiles`, `company_addresses`, `legal_representatives`, `bank_accounts`, `registration_documents` e `email_sends` é 0. A contagem dos cinco `files` referenciados é 0.

### Cenário 12 — Arquivo ainda referenciado não sai por DELETE direto

Dois casos, com linhas próprias. No primeiro, `files` referenciado por `legal_representatives.photo_file_id`. No segundo, `files` referenciado por `registration_documents.file_id`. Em cada um, `DELETE FROM files` espera `23001`, e as duas linhas (arquivo e referência) continuam.

## Ordem

1. Gravar `db/migrations/001-tabelas-v1.sql` com o bloco DDL extraído de `docs/modelo-banco.md`.
2. Conferir o `diff` desse arquivo com o bloco.
3. Subir o `postgres` do compose, se estiver parado, e criar `confere_v1_prova` vazio.
4. Aplicar o arquivo uma vez e executar os cenários 1 a 12.
5. Aplicar o arquivo de novo no mesmo banco e repetir as consultas de catálogo do cenário 1.
6. Apagar `confere_v1_prova`.

## Riscos

- **Trigger no PostgreSQL 13+.** O bloco usa `EXECUTE PROCEDURE`, forma aceita desde antes do 14 e ainda aceita na linha 14+, com aviso de depreciação. A imagem do repositório é `postgres:18`, que satisfaz o mínimo da spec. Aviso de depreciação não reprova. A prova do trigger é o cenário 11 (os cinco `files` somem depois do `DELETE` do cadastro) e a existência dos dois triggers no catálogo. `pg_get_triggerdef` pode exibir `EXECUTE FUNCTION`; isso não autoriza editar o arquivo. Se `postgres:18` recusar o `CREATE TRIGGER` como está no bloco, a tarefa para e relata o erro, sem alterar o SQL.
- **`gen_random_uuid`.** No 13+ a função é do núcleo; o bloco não cria `pgcrypto`. A prova confere a versão e lê `gen_random_uuid()` no default de `id`. Um servidor anterior ao 13, ou um default trocado para `uuid_generate_v4()`, não vale como prova. O arquivo não ganha `CREATE EXTENSION`.
- **`RESTRICT` no PostgreSQL 16+.** `DELETE` barrado por `ON DELETE RESTRICT` devolve `23001` (`restrict_violation`) no `postgres:18`. A prova espera `23001` no `DELETE FROM users` com cadastro presente (cenário 3) e no `DELETE FROM files` ainda referenciado (cenário 12). Inserir chave estrangeira inexistente continua `23503`. O DDL permanece `RESTRICT`.
- **Banco de teste.** O volume `confere_postgres_data` guarda o banco `confere` entre subidas; ele pode já ter objetos. A prova só corre em `confere_v1_prova`, criado na hora. Sessão aberta nesse banco impede o `DROP DATABASE` do fim e o da tentativa seguinte; as sessões de `psql` fecham antes do drop. Duas provas ao mesmo tempo no mesmo nome de banco se atropelam; corre uma por vez. Os cenários 2 a 12 deixam linhas nesse banco e por isso usam chaves que não colidem entre si.
