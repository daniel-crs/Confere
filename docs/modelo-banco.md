# Modelo do banco — Confere v1

Fonte de escopo: [docs/documento-requisitos.md](documento-requisitos.md) (R01–R08)  
Contexto de fluxos (não modela telas): [docs/mapeamento-fluxos-prototipo.md](mapeamento-fluxos-prototipo.md)  
Tarefa: [Modelo do banco](https://app.clickup.com/t/86e42mf4n)

Este documento define o **modelo relacional** da v1: diagrama ER, especificação por tabela e rastreio regra → campo/tabela. Não define ORM, endpoints nem UI.

## Decisões fixadas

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

## Diagrama ER

```mermaid
erDiagram
  users ||--o| registrations : "0..1 salvo"
  registrations ||--|| company_profiles : tem
  registrations ||--|| company_addresses : tem
  registrations ||--|| legal_representatives : tem
  registrations ||--|| bank_accounts : tem
  registrations ||--|{ registration_documents : "4 slots"
  registrations ||--o{ email_sends : historico
  files ||--o| legal_representatives : foto_3x4
  files ||--o| registration_documents : anexo
```

| Tabela | Regras | Papel |
| --- | --- | --- |
| `users` | R01 | Conta convidada (e-mail + hash de senha); sem self-service |
| `registrations` | R04–R07 | Agregado do cadastro salvo + aceite da declaração |
| `company_profiles` | R03 empresa | CNPJ, razão social, fantasia (opc.), abertura, contato (site opc.) |
| `company_addresses` | R03 endereço | CEP, logradouro, bairro, cidade, UF; complemento opcional |
| `legal_representatives` | R03 representante | Dados pessoais + FK da foto 3×4 |
| `bank_accounts` | R03 banco | Conta obrigatória; PIX opcional |
| `files` | R03 docs/foto | Metadados (mime, tamanho ≤10 MB na app, `storage_key`) |
| `registration_documents` | R03 docs | Exatamente 4 tipos de slot; 1 arquivo cada |
| `email_sends` | R05, R08 | Só envios **bem-sucedidos**; histórico acumulativo; vazio = zero linhas |

---

## Especificação por tabela

Convenções comuns:

- **PK:** `id UUID` em todas as tabelas.
- **Auditoria:** `created_at` / `updated_at` (`TIMESTAMPTZ`) onde indicado; `email_sends` usa só `sent_at` (evento imutável).
- **FKs de cadastro:** filhos de `registrations` usam `ON DELETE CASCADE`.
- **Arquivos:** remoção do cadastro cascateia filhos e, via triggers do DDL, remove metadados em `files` referenciados (binário no storage fica a cargo da aplicação).

### `users`

Conta convidada. Não há criação self-service na v1 (R01).

| Campo | Tipo | Nulo | Restrições / notas |
| --- | --- | --- | --- |
| `id` | `UUID` | N | PK |
| `email` | `TEXT` | N | UNIQUE; formato validado na aplicação |
| `password_hash` | `TEXT` | N | hash da senha (nunca senha em claro) |
| `created_at` | `TIMESTAMPTZ` | N | auditoria |
| `updated_at` | `TIMESTAMPTZ` | N | auditoria |

- **PK:** `id`
- **Uniques:** `email`
- **FKs:** —
- **Índices sugeridos:** unique em `email`

### `registrations`

Agregado do cadastro **salvo**. Existe no máximo uma linha por usuário. Só nasce após R04 (declaração marcada + confirmação).

| Campo | Tipo | Nulo | Restrições / notas |
| --- | --- | --- | --- |
| `id` | `UUID` | N | PK |
| `user_id` | `UUID` | N | UNIQUE → `users.id`; 1 cadastro salvo por usuário |
| `truth_declared_at` | `TIMESTAMPTZ` | N | instante do aceite da declaração (R04); obrigatório para persistir |
| `created_at` | `TIMESTAMPTZ` | N | primeira confirmação |
| `updated_at` | `TIMESTAMPTZ` | N | atualizado em edição (R06); **não** apaga `email_sends` |

- **PK:** `id`
- **Uniques:** `user_id`
- **FKs:** `user_id` → `users(id)` (`ON DELETE RESTRICT` ou equivalente — conta permanece sem cadastro)
- **Índices sugeridos:** unique em `user_id`

Ausência de linha em `registrations` para o usuário = Home vazia (R02 / R05).

### `company_profiles`

Dados da empresa (etapa empresa de R03).

| Campo | Tipo | Nulo | Restrições / notas |
| --- | --- | --- | --- |
| `id` | `UUID` | N | PK |
| `registration_id` | `UUID` | N | UNIQUE → `registrations.id` |
| `cnpj` | `TEXT` | N | UNIQUE; normalizado só dígitos |
| `legal_name` | `TEXT` | N | razão social |
| `trade_name` | `TEXT` | S | nome fantasia (opcional, alinhado ao Figma) |
| `opening_date` | `DATE` | N | data de abertura |
| `email` | `TEXT` | N | e-mail da empresa |
| `phone` | `TEXT` | N | telefone |
| `website` | `TEXT` | S | site (opcional, alinhado ao Figma) |
| `created_at` | `TIMESTAMPTZ` | N | auditoria |
| `updated_at` | `TIMESTAMPTZ` | N | auditoria |

- **PK:** `id`
- **Uniques:** `registration_id`, `cnpj`
- **FKs:** `registration_id` → `registrations(id)` `ON DELETE CASCADE`
- **Índices sugeridos:** unique em `registration_id`, unique em `cnpj`

### `company_addresses`

Endereço da empresa (etapa endereço de R03).

| Campo | Tipo | Nulo | Restrições / notas |
| --- | --- | --- | --- |
| `id` | `UUID` | N | PK |
| `registration_id` | `UUID` | N | UNIQUE → `registrations.id` |
| `postal_code` | `TEXT` | N | CEP (normalização na app) |
| `street` | `TEXT` | N | logradouro / endereço |
| `neighborhood` | `TEXT` | N | bairro |
| `city` | `TEXT` | N | cidade |
| `uf` | `CHAR(2)` | N | UF |
| `complement` | `TEXT` | S | opcional |
| `created_at` | `TIMESTAMPTZ` | N | auditoria |
| `updated_at` | `TIMESTAMPTZ` | N | auditoria |

- **PK:** `id`
- **Uniques:** `registration_id`
- **FKs:** `registration_id` → `registrations(id)` `ON DELETE CASCADE`
- **Índices sugeridos:** unique em `registration_id`

### `legal_representatives`

Representante legal (etapa representante de R03), incluindo FK da foto 3×4.

| Campo | Tipo | Nulo | Restrições / notas |
| --- | --- | --- | --- |
| `id` | `UUID` | N | PK |
| `registration_id` | `UUID` | N | UNIQUE → `registrations.id` |
| `photo_file_id` | `UUID` | N | → `files.id`; foto 3×4 obrigatória |
| `full_name` | `TEXT` | N | nome completo |
| `cpf` | `TEXT` | N | normalizado só dígitos; único entre cadastros ativos |
| `rg` | `TEXT` | N | RG / órgão emissor (texto livre conforme captura) |
| `birth_date` | `DATE` | N | data de nascimento |
| `role` | `TEXT` | N | cargo / vínculo |
| `created_at` | `TIMESTAMPTZ` | N | auditoria |
| `updated_at` | `TIMESTAMPTZ` | N | auditoria |

- **PK:** `id`
- **Uniques:** `registration_id`; `cpf` (único no cadastro ativo / global entre linhas existentes)
- **FKs:**
  - `registration_id` → `registrations(id)` `ON DELETE CASCADE`
  - `photo_file_id` → `files(id)` (restringir exclusão órfã conforme DDL)
- **Índices sugeridos:** unique em `registration_id`, unique em `cpf`, índice em `photo_file_id`

### `bank_accounts`

Dados bancários (etapa banco de R03). Conta obrigatória; PIX opcional em par.

| Campo | Tipo | Nulo | Restrições / notas |
| --- | --- | --- | --- |
| `id` | `UUID` | N | PK |
| `registration_id` | `UUID` | N | UNIQUE → `registrations.id` |
| `bank_name` | `TEXT` | N | banco |
| `agency` | `TEXT` | N | agência |
| `account_number` | `TEXT` | N | conta com dígito |
| `account_type` | `TEXT` / enum | N | CHECK/enum (ex.: corrente, poupança) |
| `pix_key_type` | `TEXT` / enum | S | NULL se sem PIX |
| `pix_key` | `TEXT` | S | NULL se sem PIX |
| `created_at` | `TIMESTAMPTZ` | N | auditoria |
| `updated_at` | `TIMESTAMPTZ` | N | auditoria |

- **PK:** `id`
- **Uniques:** `registration_id`
- **FKs:** `registration_id` → `registrations(id)` `ON DELETE CASCADE`
- **CHECKs:**
  - `account_type` ∈ conjunto fechado definido no DDL
  - `(pix_key_type IS NULL) = (pix_key IS NULL)` — ambos NULL ou ambos preenchidos
- **Índices sugeridos:** unique em `registration_id`

### `files`

Metadados de arquivos (foto 3×4 e documentos). Binário fica no storage externo.

| Campo | Tipo | Nulo | Restrições / notas |
| --- | --- | --- | --- |
| `id` | `UUID` | N | PK |
| `storage_key` | `TEXT` | N | caminho/chave no storage |
| `mime_type` | `TEXT` | N | PDF/JPG/PNG (validação na app) |
| `size_bytes` | `BIGINT` | N | ≤ 10 MB enforced na aplicação |
| `original_filename` | `TEXT` | N | nome original do upload |
| `created_at` | `TIMESTAMPTZ` | N | auditoria |
| `updated_at` | `TIMESTAMPTZ` | N | auditoria |

- **PK:** `id`
- **Uniques:** `storage_key` (recomendado)
- **FKs:** —
- **Notas:** limite de 10 MB e tipos aceitos são regra de aplicação (R03), não necessariamente CHECK no banco.

### `registration_documents`

Quatro slots obrigatórios de documento por cadastro (R03).

| Campo | Tipo | Nulo | Restrições / notas |
| --- | --- | --- | --- |
| `id` | `UUID` | N | PK |
| `registration_id` | `UUID` | N | → `registrations.id` |
| `document_type` | `TEXT` / enum | N | ver valores abaixo |
| `file_id` | `UUID` | N | → `files.id` |
| `created_at` | `TIMESTAMPTZ` | N | auditoria |
| `updated_at` | `TIMESTAMPTZ` | N | auditoria |

Valores de `document_type`:

| Valor | Documento |
| --- | --- |
| `cnpj_card` | Cartão CNPJ |
| `company_address_proof` | Comprovante de endereço da empresa |
| `legal_rep_id` | Documento de identidade do representante |
| `bank_proof` | Comprovante bancário |

- **PK:** `id`
- **Uniques:** (`registration_id`, `document_type`) — exatamente um arquivo por slot
- **FKs:**
  - `registration_id` → `registrations(id)` `ON DELETE CASCADE`
  - `file_id` → `files(id)`
- **Índices sugeridos:** unique composto (`registration_id`, `document_type`); índice em `file_id`

Cadastro completo exige as **4** linhas (uma por tipo). A aplicação garante o conjunto completo antes de R04.

### `email_sends`

Histórico de envios **bem-sucedidos** à equipe Zello (R05, R08). Falha de envio **não** gera linha.

| Campo | Tipo | Nulo | Restrições / notas |
| --- | --- | --- | --- |
| `id` | `UUID` | N | PK |
| `registration_id` | `UUID` | N | → `registrations.id` |
| `sent_at` | `TIMESTAMPTZ` | N | momento do sucesso |
| `recipient` | `TEXT` | N | destinatário (equipe Zello) |
| `created_at` | `TIMESTAMPTZ` | N | auditoria de inserção (igual a `sent_at` na prática) |

- **PK:** `id`
- **Uniques:** —
- **FKs:** `registration_id` → `registrations(id)` `ON DELETE CASCADE` (R07 remove o histórico junto)
- **Índices sugeridos:** (`registration_id`, `sent_at DESC`) para listar histórico

Zero linhas = histórico vazio / “ainda não enviado”.

---

## Status de envio (R05) — derivado

Sem coluna de status redundante obrigatória:

| Situação | Derivação |
| --- | --- |
| Ainda não enviado | nenhuma linha em `email_sends` para o `registration_id` |
| Já enviado | existe ≥ 1 linha; UI usa último `sent_at` e lista ordenada |

Edição (R06) atualiza `registrations.updated_at` e dados filhos, **sem** apagar `email_sends`.

---

## Exclusão (R07)

Hard delete do agregado `registrations` (`DELETE FROM registrations WHERE id = …`):

1. `ON DELETE CASCADE` remove filhos 1:1 (`company_profiles`, `company_addresses`, `legal_representatives`, `bank_accounts`).
2. Remove `registration_documents` e `email_sends`.
3. Triggers `AFTER DELETE` em representante/documentos removem metadados em `files`; a aplicação remove o binário no storage.
4. O `users` permanece (`ON DELETE RESTRICT` na FK); sem linha em `registrations` → estado sem cadastro.

---

## Regra → campo / tabela (R01–R08)

| Regra | O que precisa no modelo | Onde vive |
| --- | --- | --- |
| **R01** Autenticar convidado | Conta com e-mail e senha; sem self-service | `users.email`, `users.password_hash`; existência de conta é pré-condição (sem tabela de signup) |
| **R01** Pós-login conforme cadastro | Distinguir Home vazia vs. salva | presença/ausência de `registrations` para `user_id` |
| **R02** Sem cadastro salvo | Estado vazio; ações de gestão indisponíveis | zero linhas em `registrations` (e filhos) |
| **R02** Checklist 4 docs | Só orientação de UI; não persiste checklist | tipos em `registration_documents.document_type` (quando salvos) |
| **R02** Sem rascunho | Iniciar formulário não cria linha | sem tabela de draft; nada em `registrations` até R04 |
| **R03** Dados da empresa | CNPJ, razão, abertura, contato; fantasia e site opcionais | `company_profiles.*` (`trade_name`, `website` NULL) |
| **R03** Endereço | CEP, logradouro, bairro, cidade, UF; complemento opcional | `company_addresses.*` (`complement` NULL) |
| **R03** Representante + foto 3×4 | Dados pessoais + arquivo obrigatório | `legal_representatives.*`, `photo_file_id` → `files` |
| **R03** Banco + PIX opcional | Conta obrigatória; PIX em par | `bank_accounts.*` + CHECK PIX |
| **R03** 4 documentos ≤10 MB | 4 slots tipados + metadados de arquivo | `registration_documents` + `files` (`mime_type`, `size_bytes`) |
| **R03** Preenchimento não substitui salvo | Dados em edição só no cliente até confirmar | sem persistência intermediária; update só via R04 |
| **R04** Declaração + salvar | Aceite obrigatório no momento da persistência | `registrations.truth_declared_at` NOT NULL |
| **R04** 1 cadastro por usuário | Agregado único | `registrations.user_id` UNIQUE |
| **R04** Persistência completa | Seções 1:1 + 4 docs | filhos de `registrations` + `registration_documents` |
| **R05** Visualizar salvo | Consulta do persistido | leitura do agregado `registrations` e filhos |
| **R05** Status / histórico de envio | Inclui estado vazio | `email_sends` (0..N); status derivado |
| **R06** Editar / atualizar | Atualiza dados; mantém histórico | `updated_at` + update dos filhos; `email_sends` intacto |
| **R06** Só após declaração | Nova confirmação | atualiza `truth_declared_at` / `updated_at` no save |
| **R07** Exclusão total | Hard delete dados + docs + envios | `DELETE registrations` com CASCADE (+ limpeza de `files`/storage) |
| **R07** Usuário sem cadastro depois | Conta permanece | `users` sem `registrations` |
| **R08** Envio bem-sucedido | Registro acumulativo | insert em `email_sends` |
| **R08** Falha de envio | Não polui histórico | nenhuma linha em falha |
| **R08** Reenvio | Histórico cresce | novas linhas em `email_sends` |
| **R08** Conteúdo enviado = persistido | Não envia rascunho | lê o agregado salvo; envio não altera filhos |

---

## Fora do modelo v1

| Item | Motivo |
| --- | --- |
| Recuperação de senha / tokens | Fora do comportamento da v1 |
| Self-service de conta | Acesso só por convite |
| Checklist de 9 documentos | v1 usa exatamente 4 slots |
| Tabela de rascunho / sync multi-dispositivo | Só cadastro confirmado |
| Soft delete (`deleted_at`) | Exclusão hard (R07) |
| Coluna redundante de “status de envio” | Derivado de `email_sends` |

## DDL PostgreSQL

Script completo da v1: enums, tabelas, FKs, CHECKs, índices e comportamento `ON DELETE`. Sem ORM até a stack estar definida.

```sql
-- Confere v1 — schema PostgreSQL
-- Requer PostgreSQL 13+ (gen_random_uuid() nativo)

BEGIN;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

CREATE TYPE account_type AS ENUM (
  'checking',  -- conta corrente
  'savings'    -- conta poupança
);

CREATE TYPE pix_key_type AS ENUM (
  'cpf',
  'cnpj',
  'email',
  'phone',
  'random'
);

CREATE TYPE document_type AS ENUM (
  'cnpj_card',
  'company_address_proof',
  'legal_rep_id',
  'bank_proof'
);

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------

CREATE TABLE users (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email          TEXT NOT NULL,
  password_hash  TEXT NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT users_email_key UNIQUE (email)
);

CREATE TABLE files (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  storage_key        TEXT NOT NULL,
  mime_type          TEXT NOT NULL,
  size_bytes         BIGINT NOT NULL,
  original_filename  TEXT NOT NULL,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT files_storage_key_key UNIQUE (storage_key),
  CONSTRAINT files_size_bytes_positive CHECK (size_bytes > 0)
);

CREATE TABLE registrations (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             UUID NOT NULL,
  truth_declared_at   TIMESTAMPTZ NOT NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT registrations_user_id_key UNIQUE (user_id),
  CONSTRAINT registrations_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT
);

CREATE TABLE company_profiles (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id  UUID NOT NULL,
  cnpj             TEXT NOT NULL,
  legal_name       TEXT NOT NULL,
  trade_name       TEXT,
  opening_date     DATE NOT NULL,
  email            TEXT NOT NULL,
  phone            TEXT NOT NULL,
  website          TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT company_profiles_registration_id_key UNIQUE (registration_id),
  CONSTRAINT company_profiles_cnpj_key UNIQUE (cnpj),
  CONSTRAINT company_profiles_registration_id_fkey
    FOREIGN KEY (registration_id) REFERENCES registrations (id) ON DELETE CASCADE
);

CREATE TABLE company_addresses (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id  UUID NOT NULL,
  postal_code      TEXT NOT NULL,
  street           TEXT NOT NULL,
  neighborhood     TEXT NOT NULL,
  city             TEXT NOT NULL,
  uf               CHAR(2) NOT NULL,
  complement       TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT company_addresses_registration_id_key UNIQUE (registration_id),
  CONSTRAINT company_addresses_uf_len CHECK (char_length(uf) = 2),
  CONSTRAINT company_addresses_registration_id_fkey
    FOREIGN KEY (registration_id) REFERENCES registrations (id) ON DELETE CASCADE
);

CREATE TABLE legal_representatives (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id  UUID NOT NULL,
  photo_file_id    UUID NOT NULL,
  full_name        TEXT NOT NULL,
  cpf              TEXT NOT NULL,
  rg               TEXT NOT NULL,
  birth_date       DATE NOT NULL,
  role             TEXT NOT NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT legal_representatives_registration_id_key UNIQUE (registration_id),
  CONSTRAINT legal_representatives_cpf_key UNIQUE (cpf),
  CONSTRAINT legal_representatives_photo_file_id_key UNIQUE (photo_file_id),
  CONSTRAINT legal_representatives_registration_id_fkey
    FOREIGN KEY (registration_id) REFERENCES registrations (id) ON DELETE CASCADE,
  CONSTRAINT legal_representatives_photo_file_id_fkey
    FOREIGN KEY (photo_file_id) REFERENCES files (id) ON DELETE RESTRICT
);

CREATE TABLE bank_accounts (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id  UUID NOT NULL,
  bank_name        TEXT NOT NULL,
  agency           TEXT NOT NULL,
  account_number   TEXT NOT NULL,
  account_type     account_type NOT NULL,
  pix_key_type     pix_key_type,
  pix_key          TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT bank_accounts_registration_id_key UNIQUE (registration_id),
  CONSTRAINT bank_accounts_pix_pair_chk CHECK (
    (pix_key_type IS NULL) = (pix_key IS NULL)
  ),
  CONSTRAINT bank_accounts_registration_id_fkey
    FOREIGN KEY (registration_id) REFERENCES registrations (id) ON DELETE CASCADE
);

CREATE TABLE registration_documents (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id  UUID NOT NULL,
  document_type    document_type NOT NULL,
  file_id          UUID NOT NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT registration_documents_registration_id_document_type_key
    UNIQUE (registration_id, document_type),
  CONSTRAINT registration_documents_file_id_key UNIQUE (file_id),
  CONSTRAINT registration_documents_registration_id_fkey
    FOREIGN KEY (registration_id) REFERENCES registrations (id) ON DELETE CASCADE,
  CONSTRAINT registration_documents_file_id_fkey
    FOREIGN KEY (file_id) REFERENCES files (id) ON DELETE RESTRICT
);

CREATE TABLE email_sends (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id  UUID NOT NULL,
  sent_at          TIMESTAMPTZ NOT NULL,
  recipient        TEXT NOT NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT email_sends_registration_id_fkey
    FOREIGN KEY (registration_id) REFERENCES registrations (id) ON DELETE CASCADE
);

-- ---------------------------------------------------------------------------
-- Índices
-- Uniques naturais (email, cnpj, user_id, registration_id 1:1, file_id,
-- (registration_id, document_type)) já criam índices via CONSTRAINT UNIQUE.
-- Abaixo: FKs sem unique próprio e padrão de consulta do histórico.
-- ---------------------------------------------------------------------------

CREATE INDEX idx_registration_documents_registration_id
  ON registration_documents (registration_id);

CREATE INDEX idx_email_sends_registration_id_sent_at
  ON email_sends (registration_id, sent_at DESC);

-- ---------------------------------------------------------------------------
-- ON DELETE: limpeza de metadados em files (R07)
--
-- Filhos de registrations usam ON DELETE CASCADE.
-- FKs para files usam ON DELETE RESTRICT (evita apagar arquivo ainda referenciado).
-- Após CASCADE remover legal_representatives / registration_documents,
-- triggers abaixo apagam as linhas órfãs em files.
-- O binário no storage externo é responsabilidade da aplicação.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION purge_file_after_ref_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_ARGV[0] = 'photo' THEN
    DELETE FROM files WHERE id = OLD.photo_file_id;
  ELSIF TG_ARGV[0] = 'document' THEN
    DELETE FROM files WHERE id = OLD.file_id;
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER trg_legal_representatives_purge_photo
AFTER DELETE ON legal_representatives
FOR EACH ROW
EXECUTE PROCEDURE purge_file_after_ref_delete('photo');

CREATE TRIGGER trg_registration_documents_purge_file
AFTER DELETE ON registration_documents
FOR EACH ROW
EXECUTE PROCEDURE purge_file_after_ref_delete('document');

COMMIT;
```

### Resumo do comportamento `ON DELETE`

| Origem | Destino | Comportamento |
| --- | --- | --- |
| `registrations.user_id` | `users` | `RESTRICT` — exclusão de cadastro não remove a conta |
| Filhos 1:1 / docs / envios → `registrations` | `registrations` | `CASCADE` — `DELETE` do cadastro remove perfil, endereço, representante, banco, documentos e `email_sends` |
| `legal_representatives.photo_file_id` / `registration_documents.file_id` | `files` | `RESTRICT` + trigger `AFTER DELETE` que remove o metadado em `files` |
| `users` com cadastro existente | — | bloqueado enquanto existir `registrations` (`RESTRICT`) |

Exclusão do agregado (R07): `DELETE FROM registrations WHERE id = …;` cascateia filhos, dispara purge de `files` e deixa o `users` intacto (Home vazia).

**Nota:** em edição (R06), se a aplicação trocar `photo_file_id` / `file_id`, deve apagar o `files` antigo e o binário no storage — os triggers só cobrem delete das linhas referenciadoras.
