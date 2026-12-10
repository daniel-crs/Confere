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
    ) AS cnpj_taken,
    EXISTS (
      SELECT 1
      FROM legal_representatives
      WHERE legal_representatives.cpf = $2
    ) AS cpf_taken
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

export type FileView = {
  id: string;
  mime_type: string;
  size_bytes: number;
  original_filename: string;
  download_path: string;
  created_at: string;
};

export type RegistrationView = {
  id: string;
  truth_declared_at: string;
  created_at: string;
  updated_at: string;
  email_send_status: {
    state: 'not_sent';
    last_sent_at: null;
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

  async findTakenIdentifiers(
    cnpj: string,
    cpf: string,
  ): Promise<TakenIdentifiers> {
    const result = await this.connection().query<TakenIdentifiersRow>(
      TAKEN_IDENTIFIERS_SQL,
      [cnpj, cpf],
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
