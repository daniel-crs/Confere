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
