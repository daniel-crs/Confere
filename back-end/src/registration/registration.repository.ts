import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool, type PoolClient } from 'pg';
import type { SavedFile } from './file-store.js';
import type {
  AccountType,
  PixKeyType,
  RegistrationInput,
} from './registration.schema.js';

const PROOF_DATABASE_URL =
  'postgres://confere:confere@localhost:5432/confere_login_prova';

const REGISTRATION_EXISTS_SQL = `
  SELECT EXISTS (
    SELECT 1
    FROM registrations
    WHERE registrations.user_id = $1
  ) AS has_registration
`;

const TAKEN_IDENTIFIERS_SQL = `
  SELECT
    EXISTS (
      SELECT 1
      FROM company_profiles
      WHERE company_profiles.cnpj = $1
        AND company_profiles.registration_id IS DISTINCT FROM $3::uuid
    ) AS cnpj_taken,
    EXISTS (
      SELECT 1
      FROM legal_representatives
      WHERE legal_representatives.cpf = $2
        AND legal_representatives.registration_id IS DISTINCT FROM $3::uuid
    ) AS cpf_taken
`;

const FIND_OWN_REGISTRATION_SQL = `
  SELECT
    registrations.id,
    registrations.truth_declared_at,
    registrations.created_at,
    registrations.updated_at,
    (
      SELECT MAX(email_sends.sent_at)
      FROM email_sends
      WHERE email_sends.registration_id = registrations.id
    ) AS last_sent_at,
    company_profiles.cnpj,
    company_profiles.legal_name,
    company_profiles.trade_name,
    to_char(company_profiles.opening_date, 'YYYY-MM-DD') AS opening_date,
    company_profiles.email AS company_email,
    company_profiles.phone,
    company_profiles.website,
    company_addresses.postal_code,
    company_addresses.street,
    company_addresses.neighborhood,
    company_addresses.city,
    company_addresses.uf,
    company_addresses.complement,
    legal_representatives.full_name,
    legal_representatives.cpf,
    legal_representatives.rg,
    to_char(legal_representatives.birth_date, 'YYYY-MM-DD') AS birth_date,
    legal_representatives.role,
    photo.id AS photo_id,
    photo.mime_type AS photo_mime_type,
    photo.size_bytes AS photo_size_bytes,
    photo.original_filename AS photo_original_filename,
    photo.created_at AS photo_created_at,
    bank_accounts.bank_name,
    bank_accounts.agency,
    bank_accounts.account_number,
    bank_accounts.account_type,
    bank_accounts.pix_key_type,
    bank_accounts.pix_key
  FROM registrations
  INNER JOIN company_profiles
    ON company_profiles.registration_id = registrations.id
  INNER JOIN company_addresses
    ON company_addresses.registration_id = registrations.id
  INNER JOIN legal_representatives
    ON legal_representatives.registration_id = registrations.id
  INNER JOIN files AS photo
    ON photo.id = legal_representatives.photo_file_id
  INNER JOIN bank_accounts
    ON bank_accounts.registration_id = registrations.id
  WHERE registrations.user_id = $1
`;

const FIND_OWN_DOCUMENTS_SQL = `
  SELECT
    registration_documents.document_type,
    files.id AS file_id,
    files.mime_type,
    files.size_bytes,
    files.original_filename,
    files.created_at
  FROM registration_documents
  INNER JOIN files
    ON files.id = registration_documents.file_id
  INNER JOIN registrations
    ON registrations.id = registration_documents.registration_id
  WHERE registrations.user_id = $1
  ORDER BY CASE registration_documents.document_type
    WHEN 'cnpj_card' THEN 1
    WHEN 'company_address_proof' THEN 2
    WHEN 'legal_rep_id' THEN 3
    WHEN 'bank_proof' THEN 4
  END
`;

const FIND_OWN_REGISTRATION_ID_SQL = `
  SELECT registrations.id
  FROM registrations
  WHERE registrations.user_id = $1
`;

const FIND_OWN_EMAIL_SENDS_SQL = `
  SELECT
    email_sends.id,
    email_sends.sent_at,
    email_sends.recipient
  FROM email_sends
  WHERE email_sends.registration_id = $1
  ORDER BY email_sends.sent_at DESC
`;

const INSERT_EMAIL_SEND_SQL = `
  INSERT INTO email_sends (
    id,
    registration_id,
    sent_at,
    recipient,
    created_at
  )
  VALUES (
    gen_random_uuid(),
    $1,
    $2,
    $3,
    $2
  )
  RETURNING
    id,
    sent_at,
    recipient
`;

const FIND_OWN_FILE_SQL = `
  SELECT
    files.id,
    files.storage_key,
    files.mime_type,
    files.size_bytes,
    files.original_filename
  FROM files
  WHERE files.id = $1
    AND (
      EXISTS (
        SELECT 1
        FROM legal_representatives
        INNER JOIN registrations
          ON registrations.id = legal_representatives.registration_id
        WHERE legal_representatives.photo_file_id = files.id
          AND registrations.user_id = $2
      )
      OR EXISTS (
        SELECT 1
        FROM registration_documents
        INNER JOIN registrations
          ON registrations.id = registration_documents.registration_id
        WHERE registration_documents.file_id = files.id
          AND registrations.user_id = $2
      )
    )
`;

const INSERT_FILES_SQL = `
  INSERT INTO files (
    storage_key,
    mime_type,
    size_bytes,
    original_filename,
    created_at,
    updated_at
  )
  VALUES
    ($1, $2, $3, $4, $21, $21),
    ($5, $6, $7, $8, $21, $21),
    ($9, $10, $11, $12, $21, $21),
    ($13, $14, $15, $16, $21, $21),
    ($17, $18, $19, $20, $21, $21)
  RETURNING id, created_at
`;

const INSERT_REGISTRATION_SQL = `
  INSERT INTO registrations (
    user_id,
    truth_declared_at,
    created_at,
    updated_at
  )
  VALUES ($1, $2, $2, $2)
  RETURNING id, truth_declared_at, created_at, updated_at
`;

const INSERT_COMPANY_SQL = `
  INSERT INTO company_profiles (
    registration_id,
    cnpj,
    legal_name,
    trade_name,
    opening_date,
    email,
    phone,
    website,
    created_at,
    updated_at
  )
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9)
`;

const INSERT_ADDRESS_SQL = `
  INSERT INTO company_addresses (
    registration_id,
    postal_code,
    street,
    neighborhood,
    city,
    uf,
    complement,
    created_at,
    updated_at
  )
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8)
`;

const INSERT_LEGAL_REPRESENTATIVE_SQL = `
  INSERT INTO legal_representatives (
    registration_id,
    photo_file_id,
    full_name,
    cpf,
    rg,
    birth_date,
    role,
    created_at,
    updated_at
  )
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8)
`;

const INSERT_BANK_ACCOUNT_SQL = `
  INSERT INTO bank_accounts (
    registration_id,
    bank_name,
    agency,
    account_number,
    account_type,
    pix_key_type,
    pix_key,
    created_at,
    updated_at
  )
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8)
`;

const INSERT_DOCUMENTS_SQL = `
  INSERT INTO registration_documents (
    registration_id,
    document_type,
    file_id,
    created_at,
    updated_at
  )
  VALUES
    ($1, 'cnpj_card', $2, $6, $6),
    ($1, 'company_address_proof', $3, $6, $6),
    ($1, 'legal_rep_id', $4, $6, $6),
    ($1, 'bank_proof', $5, $6, $6)
`;

const UPDATE_REGISTRATION_SQL = `
  UPDATE registrations
  SET
    truth_declared_at = $2,
    updated_at = $2
  WHERE user_id = $1
  RETURNING id, truth_declared_at, created_at, updated_at
`;

const UPDATE_COMPANY_SQL = `
  UPDATE company_profiles
  SET
    cnpj = $2,
    legal_name = $3,
    trade_name = $4,
    opening_date = $5,
    email = $6,
    phone = $7,
    website = $8,
    updated_at = $9
  WHERE registration_id = $1
`;

const UPDATE_ADDRESS_SQL = `
  UPDATE company_addresses
  SET
    postal_code = $2,
    street = $3,
    neighborhood = $4,
    city = $5,
    uf = $6,
    complement = $7,
    updated_at = $8
  WHERE registration_id = $1
`;

const UPDATE_LEGAL_REPRESENTATIVE_SQL = `
  UPDATE legal_representatives
  SET
    full_name = $2,
    cpf = $3,
    rg = $4,
    birth_date = $5,
    role = $6,
    updated_at = $7
  WHERE registration_id = $1
`;

const UPDATE_BANK_ACCOUNT_SQL = `
  UPDATE bank_accounts
  SET
    bank_name = $2,
    agency = $3,
    account_number = $4,
    account_type = $5,
    pix_key_type = $6,
    pix_key = $7,
    updated_at = $8
  WHERE registration_id = $1
`;

const INSERT_ONE_FILE_SQL = `
  INSERT INTO files (
    storage_key,
    mime_type,
    size_bytes,
    original_filename,
    created_at,
    updated_at
  )
  VALUES ($1, $2, $3, $4, $5, $5)
  RETURNING id, created_at
`;

const SELECT_PHOTO_FILE_SQL = `
  SELECT
    files.id,
    files.storage_key,
    files.mime_type,
    files.size_bytes,
    files.original_filename
  FROM legal_representatives
  INNER JOIN files
    ON files.id = legal_representatives.photo_file_id
  WHERE legal_representatives.registration_id = $1
`;

const UPDATE_PHOTO_FILE_SQL = `
  UPDATE legal_representatives
  SET
    photo_file_id = $2,
    updated_at = $3
  WHERE registration_id = $1
`;

const SELECT_DOCUMENT_FILE_SQL = `
  SELECT
    files.id,
    files.storage_key,
    files.mime_type,
    files.size_bytes,
    files.original_filename
  FROM registration_documents
  INNER JOIN files
    ON files.id = registration_documents.file_id
  WHERE registration_documents.registration_id = $1
    AND registration_documents.document_type = $2
`;

const UPDATE_DOCUMENT_FILE_SQL = `
  UPDATE registration_documents
  SET
    file_id = $3,
    updated_at = $4
  WHERE registration_id = $1
    AND document_type = $2
`;

const DELETE_FILE_SQL = `
  DELETE FROM files
  WHERE id = $1
`;

const DOCUMENT_TYPES = [
  'cnpj_card',
  'company_address_proof',
  'legal_rep_id',
  'bank_proof',
] as const;

type RegistrationExistsRow = {
  has_registration: boolean;
};

type TakenIdentifiersRow = {
  cnpj_taken: boolean;
  cpf_taken: boolean;
};

type FileRow = {
  id: string;
  created_at: Date | string;
};

type RegistrationRow = {
  id: string;
  truth_declared_at: Date | string;
  created_at: Date | string;
  updated_at: Date | string;
};

type OwnRegistrationRow = {
  id: string;
  truth_declared_at: Date | string;
  created_at: Date | string;
  updated_at: Date | string;
  last_sent_at: Date | string | null;
  cnpj: string;
  legal_name: string;
  trade_name: string | null;
  opening_date: string;
  company_email: string;
  phone: string;
  website: string | null;
  postal_code: string;
  street: string;
  neighborhood: string;
  city: string;
  uf: string;
  complement: string | null;
  full_name: string;
  cpf: string;
  rg: string;
  birth_date: string;
  role: string;
  photo_id: string;
  photo_mime_type: string;
  photo_size_bytes: string | number;
  photo_original_filename: string;
  photo_created_at: Date | string;
  bank_name: string;
  agency: string;
  account_number: string;
  account_type: AccountType;
  pix_key_type: PixKeyType | null;
  pix_key: string | null;
};

type OwnDocumentRow = {
  document_type: (typeof DOCUMENT_TYPES)[number];
  file_id: string;
  mime_type: string;
  size_bytes: string | number;
  original_filename: string;
  created_at: Date | string;
};

type OwnRegistrationIdRow = {
  id: string;
};

type OwnEmailSendRow = {
  id: string;
  sent_at: Date | string;
  recipient: string;
};

type OwnFileRow = {
  id: string;
  storage_key: string;
  mime_type: string;
  size_bytes: string | number;
  original_filename: string;
};

type StoredFileRow = {
  id: string;
  storage_key: string;
  mime_type: string;
  size_bytes: string | number;
  original_filename: string;
};

export type TakenIdentifiers = {
  cnpj: boolean;
  cpf: boolean;
};

export type RegistrationDraft = {
  userId: string;
  recordedAt: Date;
  company: RegistrationInput['company'];
  address: RegistrationInput['address'];
  legal_representative: Omit<
    RegistrationInput['legal_representative'],
    'photo'
  > & {
    photo: SavedFile;
  };
  bank_account: RegistrationInput['bank_account'];
  documents: {
    cnpj_card: SavedFile;
    company_address_proof: SavedFile;
    legal_rep_id: SavedFile;
    bank_proof: SavedFile;
  };
};

export type RegistrationUpdateDraft = {
  userId: string;
  recordedAt: Date;
  company: RegistrationInput['company'];
  address: RegistrationInput['address'];
  legal_representative: Omit<
    RegistrationInput['legal_representative'],
    'photo'
  > & {
    photo?: SavedFile;
  };
  bank_account: RegistrationInput['bank_account'];
  documents: {
    cnpj_card?: SavedFile;
    company_address_proof?: SavedFile;
    legal_rep_id?: SavedFile;
    bank_proof?: SavedFile;
  };
};

export type RegistrationUpdateResult = {
  view: RegistrationView;
  obsoleteFiles: SavedFile[];
};

export type FileView = {
  id: string;
  mime_type: string;
  size_bytes: number;
  original_filename: string;
  download_path: string;
  created_at: string;
};

export type EmailSendView = {
  id: string;
  sent_at: string;
  recipient: string;
};

export type EmailSendsView = {
  email_sends: EmailSendView[];
};

export type OwnedStoredFile = {
  id: string;
  storageKey: string;
  mimeType: string;
  originalFilename: string;
  sizeBytes: number;
};

export type RegistrationView = {
  id: string;
  truth_declared_at: string;
  created_at: string;
  updated_at: string;
  email_send_status: {
    state: 'not_sent' | 'sent';
    last_sent_at: string | null;
  };
  company: RegistrationInput['company'];
  address: RegistrationInput['address'];
  legal_representative: Omit<
    RegistrationInput['legal_representative'],
    'photo'
  > & {
    photo: FileView;
  };
  bank_account: {
    bank_name: string;
    agency: string;
    account_number: string;
    account_type: AccountType;
    pix_key_type: PixKeyType | null;
    pix_key: string | null;
  };
  documents: Array<{
    document_type: (typeof DOCUMENT_TYPES)[number];
    file: FileView;
  }>;
};

@Injectable()
export class RegistrationRepository implements OnModuleDestroy {
  private pool: Pool | undefined;

  async hasRegistration(userId: string): Promise<boolean> {
    const result = await this.connection().query<RegistrationExistsRow>(
      REGISTRATION_EXISTS_SQL,
      [userId],
    );
    return result.rows[0]?.has_registration === true;
  }

  async findOwn(userId: string): Promise<RegistrationView | null> {
    const pool = this.connection();
    const registration = await pool.query<OwnRegistrationRow>(
      FIND_OWN_REGISTRATION_SQL,
      [userId],
    );
    const row = registration.rows[0];
    if (!row) {
      return null;
    }
    const documents = await pool.query<OwnDocumentRow>(FIND_OWN_DOCUMENTS_SQL, [
      userId,
    ]);
    return toOwnRegistrationView(row, documents.rows);
  }

  async findOwnEmailSends(userId: string): Promise<EmailSendsView | null> {
    const pool = this.connection();
    const registration = await pool.query<OwnRegistrationIdRow>(
      FIND_OWN_REGISTRATION_ID_SQL,
      [userId],
    );
    const registrationId = registration.rows[0]?.id;
    if (!registrationId) {
      return null;
    }
    const sends = await pool.query<OwnEmailSendRow>(FIND_OWN_EMAIL_SENDS_SQL, [
      registrationId,
    ]);
    return {
      email_sends: sends.rows.map(toEmailSendView),
    };
  }

  async insertEmailSend(
    registrationId: string,
    sentAt: Date,
    recipient: string,
  ): Promise<EmailSendView> {
    const result = await this.connection().query<OwnEmailSendRow>(
      INSERT_EMAIL_SEND_SQL,
      [registrationId, sentAt, recipient],
    );
    const row = result.rows[0];
    if (!row) {
      throw new Error('O envio não devolveu a linha gravada.');
    }
    return toEmailSendView(row);
  }

  async findOwnFile(
    userId: string,
    fileId: string,
  ): Promise<OwnedStoredFile | null> {
    const result = await this.connection().query<OwnFileRow>(FIND_OWN_FILE_SQL, [
      fileId,
      userId,
    ]);
    const row = result.rows[0];
    if (!row) {
      return null;
    }
    return {
      id: row.id,
      storageKey: row.storage_key,
      mimeType: row.mime_type,
      originalFilename: row.original_filename,
      sizeBytes: Number(row.size_bytes),
    };
  }

  async findTakenIdentifiers(
    cnpj: string,
    cpf: string,
    excludeRegistrationId?: string,
  ): Promise<TakenIdentifiers> {
    const result = await this.connection().query<TakenIdentifiersRow>(
      TAKEN_IDENTIFIERS_SQL,
      [cnpj, cpf, excludeRegistrationId ?? null],
    );
    const row = result.rows[0];
    return {
      cnpj: row?.cnpj_taken === true,
      cpf: row?.cpf_taken === true,
    };
  }

  async inTransaction<T>(
    write: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    const client = await this.connection().connect();
    try {
      await client.query('BEGIN');
      const saved = await write(client);
      await client.query('COMMIT');
      return saved;
    } catch (error) {
      await rollbackQuietly(client);
      throw error;
    } finally {
      client.release();
    }
  }

  async insertRegistration(
    client: PoolClient,
    draft: RegistrationDraft,
  ): Promise<RegistrationView> {
    const files = await insertFiles(client, draft);
    const registration = await insertRegistrationRow(client, draft);
    await insertCompany(client, registration.id, draft);
    await insertAddress(client, registration.id, draft);
    await insertLegalRepresentative(
      client,
      registration.id,
      files[0].id,
      draft,
    );
    await insertBankAccount(client, registration.id, draft);
    await insertDocuments(client, registration.id, files, draft);
    return toRegistrationView(registration, draft, files);
  }

  async updateRegistration(
    client: PoolClient,
    draft: RegistrationUpdateDraft,
  ): Promise<RegistrationUpdateResult> {
    const registration = await updateRegistrationRow(client, draft);
    await updateCompany(client, registration.id, draft);
    await updateAddress(client, registration.id, draft);
    await updateLegalRepresentative(client, registration.id, draft);
    await updateBankAccount(client, registration.id, draft);
    const obsoleteFiles: SavedFile[] = [];
    if (draft.legal_representative.photo) {
      obsoleteFiles.push(
        await replacePhotoFile(
          client,
          registration.id,
          draft.legal_representative.photo,
          draft.recordedAt,
        ),
      );
    }
    for (const documentType of DOCUMENT_TYPES) {
      const replacement = draft.documents[documentType];
      if (!replacement) {
        continue;
      }
      obsoleteFiles.push(
        await replaceDocumentFile(
          client,
          registration.id,
          documentType,
          replacement,
          draft.recordedAt,
        ),
      );
    }
    const view = await loadOwnView(client, draft.userId);
    if (!view) {
      throw new Error('A atualização não devolveu o cadastro.');
    }
    return { view, obsoleteFiles };
  }

  async onModuleDestroy(): Promise<void> {
    const pool = this.pool;
    this.pool = undefined;
    await pool?.end();
  }

  private connection(): Pool {
    this.pool ??= new Pool({
      connectionString: process.env.DATABASE_URL || PROOF_DATABASE_URL,
    });
    return this.pool;
  }
}

async function insertFiles(
  client: PoolClient,
  draft: RegistrationDraft,
): Promise<FileRow[]> {
  const saved = savedFiles(draft);
  const params: unknown[] = [];
  for (const file of saved) {
    params.push(
      file.storageKey,
      file.mimeType,
      file.sizeBytes,
      file.originalFilename,
    );
  }
  params.push(draft.recordedAt);
  const result = await client.query<FileRow>(INSERT_FILES_SQL, params);
  if (result.rows.length !== saved.length) {
    throw new Error('A gravação não devolveu os cinco arquivos.');
  }
  return result.rows;
}

async function insertRegistrationRow(
  client: PoolClient,
  draft: RegistrationDraft,
): Promise<RegistrationRow> {
  const result = await client.query<RegistrationRow>(INSERT_REGISTRATION_SQL, [
    draft.userId,
    draft.recordedAt,
  ]);
  const row = result.rows[0];
  if (!row) {
    throw new Error('A gravação não devolveu o cadastro.');
  }
  return row;
}

async function insertCompany(
  client: PoolClient,
  registrationId: string,
  draft: RegistrationDraft,
): Promise<void> {
  const company = draft.company;
  await client.query(INSERT_COMPANY_SQL, [
    registrationId,
    company.cnpj,
    company.legal_name,
    company.trade_name,
    company.opening_date,
    company.email,
    company.phone,
    company.website,
    draft.recordedAt,
  ]);
}

async function insertAddress(
  client: PoolClient,
  registrationId: string,
  draft: RegistrationDraft,
): Promise<void> {
  const address = draft.address;
  await client.query(INSERT_ADDRESS_SQL, [
    registrationId,
    address.postal_code,
    address.street,
    address.neighborhood,
    address.city,
    address.uf,
    address.complement,
    draft.recordedAt,
  ]);
}

async function insertLegalRepresentative(
  client: PoolClient,
  registrationId: string,
  photoFileId: string,
  draft: RegistrationDraft,
): Promise<void> {
  const representative = draft.legal_representative;
  await client.query(INSERT_LEGAL_REPRESENTATIVE_SQL, [
    registrationId,
    photoFileId,
    representative.full_name,
    representative.cpf,
    representative.rg,
    representative.birth_date,
    representative.role,
    draft.recordedAt,
  ]);
}

async function insertBankAccount(
  client: PoolClient,
  registrationId: string,
  draft: RegistrationDraft,
): Promise<void> {
  const account = draft.bank_account;
  await client.query(INSERT_BANK_ACCOUNT_SQL, [
    registrationId,
    account.bank_name,
    account.agency,
    account.account_number,
    account.account_type,
    account.pix_key_type,
    account.pix_key,
    draft.recordedAt,
  ]);
}

async function insertDocuments(
  client: PoolClient,
  registrationId: string,
  files: readonly FileRow[],
  draft: RegistrationDraft,
): Promise<void> {
  await client.query(INSERT_DOCUMENTS_SQL, [
    registrationId,
    files[1]?.id,
    files[2]?.id,
    files[3]?.id,
    files[4]?.id,
    draft.recordedAt,
  ]);
}

async function updateRegistrationRow(
  client: PoolClient,
  draft: RegistrationUpdateDraft,
): Promise<RegistrationRow> {
  const result = await client.query<RegistrationRow>(UPDATE_REGISTRATION_SQL, [
    draft.userId,
    draft.recordedAt,
  ]);
  const row = result.rows[0];
  if (!row) {
    throw new Error('A atualização não devolveu o cadastro.');
  }
  return row;
}

async function updateCompany(
  client: PoolClient,
  registrationId: string,
  draft: RegistrationUpdateDraft,
): Promise<void> {
  const company = draft.company;
  await client.query(UPDATE_COMPANY_SQL, [
    registrationId,
    company.cnpj,
    company.legal_name,
    company.trade_name,
    company.opening_date,
    company.email,
    company.phone,
    company.website,
    draft.recordedAt,
  ]);
}

async function updateAddress(
  client: PoolClient,
  registrationId: string,
  draft: RegistrationUpdateDraft,
): Promise<void> {
  const address = draft.address;
  await client.query(UPDATE_ADDRESS_SQL, [
    registrationId,
    address.postal_code,
    address.street,
    address.neighborhood,
    address.city,
    address.uf,
    address.complement,
    draft.recordedAt,
  ]);
}

async function updateLegalRepresentative(
  client: PoolClient,
  registrationId: string,
  draft: RegistrationUpdateDraft,
): Promise<void> {
  const representative = draft.legal_representative;
  await client.query(UPDATE_LEGAL_REPRESENTATIVE_SQL, [
    registrationId,
    representative.full_name,
    representative.cpf,
    representative.rg,
    representative.birth_date,
    representative.role,
    draft.recordedAt,
  ]);
}

async function updateBankAccount(
  client: PoolClient,
  registrationId: string,
  draft: RegistrationUpdateDraft,
): Promise<void> {
  const account = draft.bank_account;
  await client.query(UPDATE_BANK_ACCOUNT_SQL, [
    registrationId,
    account.bank_name,
    account.agency,
    account.account_number,
    account.account_type,
    account.pix_key_type,
    account.pix_key,
    draft.recordedAt,
  ]);
}

async function replacePhotoFile(
  client: PoolClient,
  registrationId: string,
  file: SavedFile,
  recordedAt: Date,
): Promise<SavedFile> {
  const current = await client.query<StoredFileRow>(SELECT_PHOTO_FILE_SQL, [
    registrationId,
  ]);
  const old = current.rows[0];
  if (!old) {
    throw new Error('A troca de foto não encontrou o arquivo atual.');
  }
  const inserted = await insertOneFile(client, file, recordedAt);
  await client.query(UPDATE_PHOTO_FILE_SQL, [
    registrationId,
    inserted.id,
    recordedAt,
  ]);
  await client.query(DELETE_FILE_SQL, [old.id]);
  return toObsoleteFile(old);
}

async function replaceDocumentFile(
  client: PoolClient,
  registrationId: string,
  documentType: (typeof DOCUMENT_TYPES)[number],
  file: SavedFile,
  recordedAt: Date,
): Promise<SavedFile> {
  const current = await client.query<StoredFileRow>(SELECT_DOCUMENT_FILE_SQL, [
    registrationId,
    documentType,
  ]);
  const old = current.rows[0];
  if (!old) {
    throw new Error('A troca de documento não encontrou o arquivo atual.');
  }
  const inserted = await insertOneFile(client, file, recordedAt);
  await client.query(UPDATE_DOCUMENT_FILE_SQL, [
    registrationId,
    documentType,
    inserted.id,
    recordedAt,
  ]);
  await client.query(DELETE_FILE_SQL, [old.id]);
  return toObsoleteFile(old);
}

async function insertOneFile(
  client: PoolClient,
  file: SavedFile,
  recordedAt: Date,
): Promise<FileRow> {
  const result = await client.query<FileRow>(INSERT_ONE_FILE_SQL, [
    file.storageKey,
    file.mimeType,
    file.sizeBytes,
    file.originalFilename,
    recordedAt,
  ]);
  const row = result.rows[0];
  if (!row) {
    throw new Error('A gravação não devolveu o arquivo novo.');
  }
  return row;
}

async function loadOwnView(
  client: PoolClient,
  userId: string,
): Promise<RegistrationView | null> {
  const registration = await client.query<OwnRegistrationRow>(
    FIND_OWN_REGISTRATION_SQL,
    [userId],
  );
  const row = registration.rows[0];
  if (!row) {
    return null;
  }
  const documents = await client.query<OwnDocumentRow>(FIND_OWN_DOCUMENTS_SQL, [
    userId,
  ]);
  return toOwnRegistrationView(row, documents.rows);
}

function toObsoleteFile(row: StoredFileRow): SavedFile {
  return {
    storageKey: row.storage_key,
    mimeType: row.mime_type,
    originalFilename: row.original_filename,
    sizeBytes: Number(row.size_bytes),
  };
}

function savedFiles(draft: RegistrationDraft): SavedFile[] {
  return [
    draft.legal_representative.photo,
    draft.documents.cnpj_card,
    draft.documents.company_address_proof,
    draft.documents.legal_rep_id,
    draft.documents.bank_proof,
  ];
}

function toRegistrationView(
  registration: RegistrationRow,
  draft: RegistrationDraft,
  files: readonly FileRow[],
): RegistrationView {
  const photo = fileView(files[0], draft.legal_representative.photo);
  const documents = DOCUMENT_TYPES.map((documentType, index) => ({
    document_type: documentType,
    file: fileView(files[index + 1], savedFiles(draft)[index + 1]),
  }));
  return {
    id: registration.id,
    truth_declared_at: toUtcInstant(registration.truth_declared_at),
    created_at: toUtcInstant(registration.created_at),
    updated_at: toUtcInstant(registration.updated_at),
    email_send_status: {
      state: 'not_sent',
      last_sent_at: null,
    },
    company: draft.company,
    address: draft.address,
    legal_representative: {
      full_name: draft.legal_representative.full_name,
      cpf: draft.legal_representative.cpf,
      rg: draft.legal_representative.rg,
      birth_date: draft.legal_representative.birth_date,
      role: draft.legal_representative.role,
      photo,
    },
    bank_account: draft.bank_account,
    documents,
  };
}

function toOwnRegistrationView(
  row: OwnRegistrationRow,
  documents: readonly OwnDocumentRow[],
): RegistrationView {
  return {
    id: row.id,
    truth_declared_at: toUtcInstant(row.truth_declared_at),
    created_at: toUtcInstant(row.created_at),
    updated_at: toUtcInstant(row.updated_at),
    email_send_status: emailSendStatus(row.last_sent_at),
    company: {
      cnpj: row.cnpj,
      legal_name: row.legal_name,
      trade_name: row.trade_name,
      opening_date: row.opening_date,
      email: row.company_email,
      phone: row.phone,
      website: row.website,
    },
    address: {
      postal_code: row.postal_code,
      street: row.street,
      neighborhood: row.neighborhood,
      city: row.city,
      uf: row.uf.trim(),
      complement: row.complement,
    },
    legal_representative: {
      full_name: row.full_name,
      cpf: row.cpf,
      rg: row.rg,
      birth_date: row.birth_date,
      role: row.role,
      photo: storedFileView({
        id: row.photo_id,
        mime_type: row.photo_mime_type,
        size_bytes: row.photo_size_bytes,
        original_filename: row.photo_original_filename,
        created_at: row.photo_created_at,
      }),
    },
    bank_account: {
      bank_name: row.bank_name,
      agency: row.agency,
      account_number: row.account_number,
      account_type: row.account_type,
      pix_key_type: row.pix_key_type,
      pix_key: row.pix_key,
    },
    documents: documents.map((document) => ({
      document_type: document.document_type,
      file: storedFileView({
        id: document.file_id,
        mime_type: document.mime_type,
        size_bytes: document.size_bytes,
        original_filename: document.original_filename,
        created_at: document.created_at,
      }),
    })),
  };
}

function emailSendStatus(lastSentAt: Date | string | null): {
  state: 'not_sent' | 'sent';
  last_sent_at: string | null;
} {
  if (lastSentAt === null) {
    return {
      state: 'not_sent',
      last_sent_at: null,
    };
  }
  return {
    state: 'sent',
    last_sent_at: toUtcInstant(lastSentAt),
  };
}

function toEmailSendView(row: OwnEmailSendRow): EmailSendView {
  return {
    id: row.id,
    sent_at: toUtcInstant(row.sent_at),
    recipient: row.recipient,
  };
}

function fileView(
  row: FileRow | undefined,
  file: SavedFile | undefined,
): FileView {
  if (!row || !file) {
    throw new Error('A gravação não devolveu o arquivo publicado.');
  }
  return {
    id: row.id,
    mime_type: file.mimeType,
    size_bytes: file.sizeBytes,
    original_filename: file.originalFilename,
    download_path: `/v1/files/${row.id}`,
    created_at: toUtcInstant(row.created_at),
  };
}

function storedFileView(file: {
  id: string;
  mime_type: string;
  size_bytes: string | number;
  original_filename: string;
  created_at: Date | string;
}): FileView {
  return {
    id: file.id,
    mime_type: file.mime_type,
    size_bytes: Number(file.size_bytes),
    original_filename: file.original_filename,
    download_path: `/v1/files/${file.id}`,
    created_at: toUtcInstant(file.created_at),
  };
}

function toUtcInstant(value: Date | string): string {
  const instant = value instanceof Date ? value : new Date(value);
  return instant.toISOString();
}

async function rollbackQuietly(client: PoolClient): Promise<void> {
  try {
    await client.query('ROLLBACK');
  } catch {
    return;
  }
}
