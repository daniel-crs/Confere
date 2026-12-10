import { randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { type INestApplication } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { registrationBinaryDirectory } from '../src/registration/file-store.js';
import { clearIssuedSessions } from '../src/session/issued-session.js';

const DATABASE_URL =
  'postgres://confere:confere@localhost:5432/confere_consulta_prova';
const GUEST_EMAIL = 'convidado@exemplo.com';
const OTHER_EMAIL = 'outro@exemplo.com';
const PASSWORD = 'senha-exemplo';

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ISO_Z = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

const PHOTO_FILE_ID = '11111111-2222-4333-8444-555555555551';
const CNPJ_CARD_FILE_ID = '11111111-2222-4333-8444-555555555552';
const ADDRESS_PROOF_FILE_ID = '11111111-2222-4333-8444-555555555553';
const LEGAL_REP_ID_FILE_ID = '11111111-2222-4333-8444-555555555554';
const BANK_PROOF_FILE_ID = '11111111-2222-4333-8444-555555555555';
const FOREIGN_FILE_ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const MISSING_FILE_ID = '11111111-2222-4333-8444-555555555599';

const EXAMPLE_FILES = [
  {
    id: PHOTO_FILE_ID,
    mime_type: 'image/jpeg',
    original_filename: 'foto-3x4.jpg',
    size_bytes: 245760,
  },
  {
    id: CNPJ_CARD_FILE_ID,
    mime_type: 'application/pdf',
    original_filename: 'cartao-cnpj.pdf',
    size_bytes: 184320,
  },
  {
    id: ADDRESS_PROOF_FILE_ID,
    mime_type: 'application/pdf',
    original_filename: 'comprovante-endereco.pdf',
    size_bytes: 204800,
  },
  {
    id: LEGAL_REP_ID_FILE_ID,
    mime_type: 'image/png',
    original_filename: 'identidade.png',
    size_bytes: 512000,
  },
  {
    id: BANK_PROOF_FILE_ID,
    mime_type: 'image/jpeg',
    original_filename: 'comprovante-bancario.jpg',
    size_bytes: 307200,
  },
] as const;

const FORBIDDEN_KEYS = [
  'password',
  'password_hash',
  'storage_key',
  'company_profiles',
  'company_addresses',
  'legal_representatives',
  'bank_accounts',
  'registration_documents',
];

const RECORDED_AT = '2026-11-20T13:00:00.000Z';
const TRUTH_DECLARED_AT = '2026-12-02T17:40:00.000Z';

type GuestSession = {
  userId: string;
  token: string;
  registrationId: string;
};

describe('Consulta do cadastro HTTP (e2e)', () => {
  let app: INestApplication<App>;
  let pool: Pool;
  let passwordHasher: PasswordHasher;
  let passwordHash: string;

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    passwordHasher = new PasswordHasher({ logN: 10 });
    passwordHash = await passwordHasher.hash(PASSWORD);
    app = await createApp(passwordHasher);
    pool = new Pool({ connectionString: DATABASE_URL });
  }, 60_000);

  afterAll(async () => {
    await app.close();
    await pool.end();
    await clearBinaryDirectory();
  }, 60_000);

  beforeEach(async () => {
    await resetProof(pool);
  });

  it('Cenário 4 — Histórico ordenado do mais recente para o mais antigo', async () => {
    const guest = await prepareGuestWithExampleRegistration(
      app,
      pool,
      passwordHash,
    );
    await insertEmailSend(
      pool,
      guest.registrationId,
      '2026-11-20T10:00:00.000Z',
      'equipe@zello.example',
    );
    await insertEmailSend(
      pool,
      guest.registrationId,
      '2026-11-21T15:30:00.000Z',
      'equipe@zello.example',
    );

    const history = await request(app.getHttpServer())
      .get('/v1/registrations/me/email-sends')
      .set('Authorization', `Bearer ${guest.token}`);
    const registration = await request(app.getHttpServer())
      .get('/v1/registrations/me')
      .set('Authorization', `Bearer ${guest.token}`);

    expect(history.status).toBe(200);
    expect(history.body.email_sends).toHaveLength(2);
    expect(history.body.email_sends[0].sent_at).toBe(
      '2026-11-21T15:30:00.000Z',
    );
    expect(history.body.email_sends[1].sent_at).toBe(
      '2026-11-20T10:00:00.000Z',
    );
    expect(registration.status).toBe(200);
    expect(registration.body.email_send_status.last_sent_at).toBe(
      '2026-11-21T15:30:00.000Z',
    );
  });

  it('Cenário 5 — Download do próprio arquivo', async () => {
    const guest = await prepareGuestWithExampleRegistration(
      app,
      pool,
      passwordHash,
    );
    const bytes = Buffer.alloc(184320, 9);

    const response = await request(app.getHttpServer())
      .get(`/v1/files/${CNPJ_CARD_FILE_ID}`)
      .set('Authorization', `Bearer ${guest.token}`)
      .buffer(true)
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      });

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toMatch(/^application\/pdf/);
    expect(response.headers['content-disposition']).toBe(
      'attachment; filename="cartao-cnpj.pdf"',
    );
    expect(response.headers['content-length']).toBe('184320');
    expect(Buffer.isBuffer(response.body)).toBe(true);
    expect(response.body).toEqual(bytes);
    expect(JSON.stringify(response.headers)).not.toMatch(/storage_key/);
    expect(Buffer.from(response.body).toString('utf8')).not.toMatch(
      /storage_key/,
    );
  });

  it('Cenário 6 — Arquivo de outro usuário não é baixado', async () => {
    const guest = await prepareGuestWithExampleRegistration(
      app,
      pool,
      passwordHash,
    );
    await insertForeignFile(pool, passwordHash);

    const foreign = await request(app.getHttpServer())
      .get(`/v1/files/${FOREIGN_FILE_ID}`)
      .set('Authorization', `Bearer ${guest.token}`);
    const missing = await request(app.getHttpServer())
      .get(`/v1/files/${MISSING_FILE_ID}`)
      .set('Authorization', `Bearer ${guest.token}`);

    for (const response of [foreign, missing]) {
      expect(response.status).toBe(404);
      expect(response.body).toEqual({
        error: {
          code: 'not_found',
          message: 'Arquivo não encontrado.',
        },
      });
      expect(response.body.error).not.toHaveProperty('fields');
      expect(Buffer.isBuffer(response.body)).toBe(false);
    }
  });

  it('Cenário 9 — GET do cadastro com sucesso', async () => {
    const guest = await prepareGuestWithExampleRegistration(
      app,
      pool,
      passwordHash,
    );
    const before = await readState(pool);

    const response = await request(app.getHttpServer())
      .get('/v1/registrations/me')
      .set('Authorization', `Bearer ${guest.token}`);

    expect(response.status).toBe(200);
    expect(response.body.id).toMatch(UUID);
    expect(response.body.truth_declared_at).toMatch(ISO_Z);
    expect(response.body.created_at).toMatch(ISO_Z);
    expect(response.body.updated_at).toMatch(ISO_Z);
    expect(response.body.email_send_status).toEqual({
      state: 'not_sent',
      last_sent_at: null,
    });
    expect(response.body.company).toEqual({
      cnpj: '11222333000181',
      legal_name: 'Padaria Exemplo Ltda',
      trade_name: 'Padaria Exemplo',
      opening_date: '2014-05-12',
      email: 'contato@padariaexemplo.com.br',
      phone: '11987654321',
      website: 'https://padariaexemplo.com.br',
    });
    expect(response.body.address).toEqual({
      postal_code: '01310100',
      street: 'Avenida Paulista',
      neighborhood: 'Bela Vista',
      city: 'São Paulo',
      uf: 'SP',
      complement: 'Sala 12',
    });
    expect(response.body.legal_representative).toMatchObject({
      full_name: 'Maria Souza',
      cpf: '52998224725',
      rg: '123456789 SSP/SP',
      birth_date: '1986-09-03',
      role: 'Sócia-administradora',
      photo: {
        id: PHOTO_FILE_ID,
        mime_type: 'image/jpeg',
        size_bytes: 245760,
        original_filename: 'foto-3x4.jpg',
        download_path: `/v1/files/${PHOTO_FILE_ID}`,
      },
    });
    expect(response.body.legal_representative.photo.created_at).toMatch(ISO_Z);
    expect(response.body.bank_account).toEqual({
      bank_name: 'Banco do Brasil',
      agency: '1234-5',
      account_number: '123456-7',
      account_type: 'checking',
      pix_key_type: 'email',
      pix_key: 'contato@padariaexemplo.com.br',
    });
    expect(response.body.documents.map((item: { document_type: string }) => item.document_type)).toEqual([
      'cnpj_card',
      'company_address_proof',
      'legal_rep_id',
      'bank_proof',
    ]);
    expect(response.body.documents[0].file).toMatchObject({
      id: CNPJ_CARD_FILE_ID,
      mime_type: 'application/pdf',
      size_bytes: 184320,
      original_filename: 'cartao-cnpj.pdf',
      download_path: `/v1/files/${CNPJ_CARD_FILE_ID}`,
    });
    expect(response.body.documents[1].file.id).toBe(ADDRESS_PROOF_FILE_ID);
    expect(response.body.documents[2].file.id).toBe(LEGAL_REP_ID_FILE_ID);
    expect(response.body.documents[3].file.id).toBe(BANK_PROOF_FILE_ID);
    for (const key of FORBIDDEN_KEYS) {
      expect(collectKeys(response.body)).not.toContain(key);
    }
    expect(await readState(pool)).toEqual(before);
  });

  it('Cenário 10 — GET do cadastro sem sessão', async () => {
    await prepareGuestWithExampleRegistration(app, pool, passwordHash);

    const missing = await request(app.getHttpServer()).get(
      '/v1/registrations/me',
    );
    const invalid = await request(app.getHttpServer())
      .get('/v1/registrations/me')
      .set('Authorization', 'Bearer invalido');

    for (const response of [missing, invalid]) {
      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        error: {
          code: 'unauthenticated',
          message: 'Sessão ausente ou expirada.',
        },
      });
      expect(response.body.error).not.toHaveProperty('fields');
    }
  });

  it('Cenário 11 — GET do histórico sem cadastro', async () => {
    const guest = await prepareGuestWithoutRegistration(
      app,
      pool,
      passwordHash,
    );

    const response = await request(app.getHttpServer())
      .get('/v1/registrations/me/email-sends')
      .set('Authorization', `Bearer ${guest.token}`);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: {
        code: 'not_found',
        message: 'Cadastro não encontrado.',
      },
    });
    expect(response.body.error).not.toHaveProperty('fields');
    expect(response.body).not.toEqual({ email_sends: [] });
  });

  it('Cenário 12 — GET do histórico sem sessão', async () => {
    await prepareGuestWithExampleRegistration(app, pool, passwordHash);

    const missing = await request(app.getHttpServer()).get(
      '/v1/registrations/me/email-sends',
    );
    const invalid = await request(app.getHttpServer())
      .get('/v1/registrations/me/email-sends')
      .set('Authorization', 'Bearer invalido');

    for (const response of [missing, invalid]) {
      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        error: {
          code: 'unauthenticated',
          message: 'Sessão ausente ou expirada.',
        },
      });
      expect(response.body.error).not.toHaveProperty('fields');
    }
  });

  it('Cenário 13 — GET do arquivo sem sessão ou com id inválido', async () => {
    const guest = await prepareGuestWithExampleRegistration(
      app,
      pool,
      passwordHash,
    );

    const missing = await request(app.getHttpServer()).get(
      `/v1/files/${CNPJ_CARD_FILE_ID}`,
    );
    const invalid = await request(app.getHttpServer())
      .get(`/v1/files/${CNPJ_CARD_FILE_ID}`)
      .set('Authorization', 'Bearer invalido');
    const badId = await request(app.getHttpServer())
      .get('/v1/files/nao-e-uuid')
      .set('Authorization', `Bearer ${guest.token}`);

    for (const response of [missing, invalid]) {
      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        error: {
          code: 'unauthenticated',
          message: 'Sessão ausente ou expirada.',
        },
      });
      expect(response.body.error).not.toHaveProperty('fields');
      expect(Buffer.isBuffer(response.body)).toBe(false);
    }
    expect(badId.status).toBe(400);
    expect(badId.body.error.code).toBe('validation_error');
    expect(badId.body.error.message).toBe('Há campos inválidos.');
    expect(Buffer.isBuffer(badId.body)).toBe(false);
  });
});

async function createApp(
  passwordHasher: PasswordHasher,
): Promise<INestApplication<App>> {
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  })
    .overrideProvider(PasswordHasher)
    .useValue(passwordHasher)
    .compile();
  const application = moduleFixture.createNestApplication();
  await application.init();
  return application;
}

async function prepareGuestWithoutRegistration(
  application: INestApplication<App>,
  pool: Pool,
  passwordHash: string,
): Promise<{ userId: string; token: string }> {
  const userId = await insertGuest(pool, passwordHash);
  const token = await login(application);
  return { userId, token };
}

async function prepareGuestWithExampleRegistration(
  application: INestApplication<App>,
  pool: Pool,
  passwordHash: string,
): Promise<GuestSession> {
  const userId = await insertGuest(pool, passwordHash);
  const registrationId = await insertExampleRegistration(pool, userId);
  const token = await login(application);
  return { userId, token, registrationId };
}

async function login(application: INestApplication<App>): Promise<string> {
  const response = await request(application.getHttpServer())
    .post('/v1/auth/login')
    .set('Content-Type', 'application/json')
    .send({ email: GUEST_EMAIL, password: PASSWORD });
  expect(response.status).toBe(200);
  expect(typeof response.body.token).toBe('string');
  expect(response.body.token).not.toBe('');
  return response.body.token;
}

async function resetProof(pool: Pool): Promise<void> {
  clearIssuedSessions();
  await pool.query(
    `TRUNCATE TABLE
       email_sends,
       registration_documents,
       legal_representatives,
       bank_accounts,
       company_addresses,
       company_profiles,
       registrations,
       files,
       users`,
  );
  await clearBinaryDirectory();
}

async function clearBinaryDirectory(): Promise<void> {
  await rm(registrationBinaryDirectory(), { recursive: true, force: true });
}

async function insertGuest(pool: Pool, passwordHash: string): Promise<string> {
  const result = await pool.query<{ id: string }>(
    `INSERT INTO users (email, password_hash)
     VALUES ($1, $2)
     RETURNING id`,
    [GUEST_EMAIL, passwordHash],
  );
  return result.rows[0].id;
}

async function insertExampleRegistration(
  pool: Pool,
  userId: string,
): Promise<string> {
  await mkdir(registrationBinaryDirectory(), { recursive: true });
  for (const file of EXAMPLE_FILES) {
    const storageKey = randomUUID();
    const content = Buffer.alloc(
      file.size_bytes,
      file.id === CNPJ_CARD_FILE_ID ? 9 : 1,
    );
    await writeFile(
      `${registrationBinaryDirectory()}/${storageKey}`,
      content,
    );
    await pool.query(
      `INSERT INTO files (
         id, storage_key, mime_type, size_bytes, original_filename,
         created_at, updated_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $6)`,
      [
        file.id,
        storageKey,
        file.mime_type,
        file.size_bytes,
        file.original_filename,
        RECORDED_AT,
      ],
    );
  }

  const registration = await pool.query<{ id: string }>(
    `INSERT INTO registrations (user_id, truth_declared_at, created_at, updated_at)
     VALUES ($1, $2, $3, $2)
     RETURNING id`,
    [userId, TRUTH_DECLARED_AT, RECORDED_AT],
  );
  const registrationId = registration.rows[0].id;

  await pool.query(
    `INSERT INTO company_profiles (
       registration_id, cnpj, legal_name, trade_name, opening_date,
       email, phone, website, created_at, updated_at
     )
     VALUES (
       $1, '11222333000181', 'Padaria Exemplo Ltda', 'Padaria Exemplo',
       '2014-05-12', 'contato@padariaexemplo.com.br', '11987654321',
       'https://padariaexemplo.com.br', $2, $2
     )`,
    [registrationId, RECORDED_AT],
  );
  await pool.query(
    `INSERT INTO company_addresses (
       registration_id, postal_code, street, neighborhood, city, uf,
       complement, created_at, updated_at
     )
     VALUES (
       $1, '01310100', 'Avenida Paulista', 'Bela Vista', 'São Paulo', 'SP',
       'Sala 12', $2, $2
     )`,
    [registrationId, RECORDED_AT],
  );
  await pool.query(
    `INSERT INTO legal_representatives (
       registration_id, photo_file_id, full_name, cpf, rg, birth_date, role,
       created_at, updated_at
     )
     VALUES (
       $1, $2, 'Maria Souza', '52998224725', '123456789 SSP/SP', '1986-09-03',
       'Sócia-administradora', $3, $3
     )`,
    [registrationId, PHOTO_FILE_ID, RECORDED_AT],
  );
  await pool.query(
    `INSERT INTO bank_accounts (
       registration_id, bank_name, agency, account_number, account_type,
       pix_key_type, pix_key, created_at, updated_at
     )
     VALUES (
       $1, 'Banco do Brasil', '1234-5', '123456-7', 'checking',
       'email', 'contato@padariaexemplo.com.br', $2, $2
     )`,
    [registrationId, RECORDED_AT],
  );
  await pool.query(
    `INSERT INTO registration_documents (
       registration_id, document_type, file_id, created_at, updated_at
     )
     VALUES
       ($1, 'cnpj_card', $2, $6, $6),
       ($1, 'company_address_proof', $3, $6, $6),
       ($1, 'legal_rep_id', $4, $6, $6),
       ($1, 'bank_proof', $5, $6, $6)`,
    [
      registrationId,
      CNPJ_CARD_FILE_ID,
      ADDRESS_PROOF_FILE_ID,
      LEGAL_REP_ID_FILE_ID,
      BANK_PROOF_FILE_ID,
      RECORDED_AT,
    ],
  );

  return registrationId;
}

async function insertEmailSend(
  pool: Pool,
  registrationId: string,
  sentAt: string,
  recipient: string,
): Promise<void> {
  await pool.query(
    `INSERT INTO email_sends (registration_id, sent_at, recipient, created_at)
     VALUES ($1, $2, $3, $2)`,
    [registrationId, sentAt, recipient],
  );
}

async function insertForeignFile(
  pool: Pool,
  passwordHash: string,
): Promise<void> {
  const user = await pool.query<{ id: string }>(
    `INSERT INTO users (email, password_hash)
     VALUES ($1, $2)
     RETURNING id`,
    [OTHER_EMAIL, passwordHash],
  );
  const storageKey = randomUUID();
  await mkdir(registrationBinaryDirectory(), { recursive: true });
  await writeFile(
    `${registrationBinaryDirectory()}/${storageKey}`,
    Buffer.from('arquivo-alheio'),
  );
  await pool.query(
    `INSERT INTO files (
       id, storage_key, mime_type, size_bytes, original_filename,
       created_at, updated_at
     )
     VALUES ($1, $2, 'application/pdf', 14, 'alheio.pdf', $3, $3)`,
    [FOREIGN_FILE_ID, storageKey, RECORDED_AT],
  );
  const registration = await pool.query<{ id: string }>(
    `INSERT INTO registrations (user_id, truth_declared_at, created_at, updated_at)
     VALUES ($1, $2, $2, $2)
     RETURNING id`,
    [user.rows[0].id, RECORDED_AT],
  );
  const registrationId = registration.rows[0].id;
  const photoStorageKey = randomUUID();
  const photoId = randomUUID();
  await writeFile(
    `${registrationBinaryDirectory()}/${photoStorageKey}`,
    Buffer.from('foto'),
  );
  await pool.query(
    `INSERT INTO files (
       id, storage_key, mime_type, size_bytes, original_filename,
       created_at, updated_at
     )
     VALUES ($1, $2, 'image/jpeg', 4, 'foto.jpg', $3, $3)`,
    [photoId, photoStorageKey, RECORDED_AT],
  );
  await pool.query(
    `INSERT INTO company_profiles (
       registration_id, cnpj, legal_name, trade_name, opening_date,
       email, phone, website, created_at, updated_at
     )
     VALUES ($1, '99888777000155', 'Outra Empresa Ltda', NULL, '2020-01-01',
             'outra@exemplo.com', '11999999999', NULL, $2, $2)`,
    [registrationId, RECORDED_AT],
  );
  await pool.query(
    `INSERT INTO company_addresses (
       registration_id, postal_code, street, neighborhood, city, uf,
       complement, created_at, updated_at
     )
     VALUES ($1, '01310100', 'Rua Outra', 'Centro', 'São Paulo', 'SP',
             NULL, $2, $2)`,
    [registrationId, RECORDED_AT],
  );
  await pool.query(
    `INSERT INTO legal_representatives (
       registration_id, photo_file_id, full_name, cpf, rg, birth_date, role,
       created_at, updated_at
     )
     VALUES ($1, $2, 'Outra Pessoa', '11144477735', 'RG 1', '1990-01-01',
             'Sócia', $3, $3)`,
    [registrationId, photoId, RECORDED_AT],
  );
  await pool.query(
    `INSERT INTO bank_accounts (
       registration_id, bank_name, agency, account_number, account_type,
       pix_key_type, pix_key, created_at, updated_at
     )
     VALUES ($1, 'Banco Outro', '0001', '12345-6', 'checking', NULL, NULL, $2, $2)`,
    [registrationId, RECORDED_AT],
  );
  await pool.query(
    `INSERT INTO registration_documents (
       registration_id, document_type, file_id, created_at, updated_at
     )
     VALUES ($1, 'cnpj_card', $2, $3, $3)`,
    [registrationId, FOREIGN_FILE_ID, RECORDED_AT],
  );
}

async function readState(pool: Pool): Promise<unknown> {
  const result = await pool.query<{ state: unknown }>(
    `SELECT json_build_object(
       'users', (
         SELECT coalesce(json_agg(to_json(users) ORDER BY users.id), '[]'::json)
         FROM users
       ),
       'registrations', (
         SELECT coalesce(json_agg(to_json(registrations) ORDER BY registrations.id), '[]'::json)
         FROM registrations
       ),
       'company_profiles', (
         SELECT coalesce(json_agg(to_json(company_profiles) ORDER BY company_profiles.id), '[]'::json)
         FROM company_profiles
       ),
       'company_addresses', (
         SELECT coalesce(json_agg(to_json(company_addresses) ORDER BY company_addresses.id), '[]'::json)
         FROM company_addresses
       ),
       'legal_representatives', (
         SELECT coalesce(json_agg(to_json(legal_representatives) ORDER BY legal_representatives.id), '[]'::json)
         FROM legal_representatives
       ),
       'bank_accounts', (
         SELECT coalesce(json_agg(to_json(bank_accounts) ORDER BY bank_accounts.id), '[]'::json)
         FROM bank_accounts
       ),
       'registration_documents', (
         SELECT coalesce(json_agg(to_json(registration_documents) ORDER BY registration_documents.id), '[]'::json)
         FROM registration_documents
       ),
       'files', (
         SELECT coalesce(json_agg(to_json(files) ORDER BY files.id), '[]'::json)
         FROM files
       ),
       'email_sends', (
         SELECT coalesce(json_agg(to_json(email_sends) ORDER BY email_sends.id), '[]'::json)
         FROM email_sends
       )
     ) AS state`,
  );
  return result.rows[0].state;
}

function collectKeys(value: unknown, keys: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectKeys(item, keys);
    }
    return keys;
  }
  if (typeof value === 'object' && value !== null) {
    for (const [key, nested] of Object.entries(value)) {
      keys.push(key);
      collectKeys(nested, keys);
    }
  }
  return keys;
}
