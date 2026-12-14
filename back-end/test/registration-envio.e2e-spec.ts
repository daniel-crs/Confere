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
import {
  EMAIL_RECIPIENT_PROCESS_ENV,
  EMAIL_SENDER_PROCESS_ENV,
  FAILING_EMAIL_SENDER,
  SMTP_JSON_TRANSPORT,
  SMTP_TRANSPORT_PROCESS_ENV,
} from '../src/registration/registration.email-sender.js';
import { clearIssuedSessions } from '../src/session/issued-session.js';

const DATABASE_URL =
  'postgres://confere:confere@localhost:5432/confere_envio_prova';
const GUEST_EMAIL = 'convidado@exemplo.com';
const PASSWORD = 'senha-exemplo';
const CONFIGURED_RECIPIENT = 'envio@zello.example';
const IGNORED_RECIPIENT = 'nao-e-o-destinatario@exemplo.com';
const PRIOR_SENT_AT = '2026-11-21T15:30:00.000Z';
const PRIOR_SENT_INSTANT = '2026-11-21T15:30:00Z';
const PRIOR_RECIPIENT = 'equipe@zello.example';

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ISO_Z = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

const PHOTO_FILE_ID = '11111111-2222-4333-8444-555555555551';
const CNPJ_CARD_FILE_ID = '11111111-2222-4333-8444-555555555552';
const ADDRESS_PROOF_FILE_ID = '11111111-2222-4333-8444-555555555553';
const LEGAL_REP_ID_FILE_ID = '11111111-2222-4333-8444-555555555554';
const BANK_PROOF_FILE_ID = '11111111-2222-4333-8444-555555555555';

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

const RECORDED_AT = '2026-11-20T13:00:00.000Z';
const TRUTH_DECLARED_AT = '2026-12-02T17:40:00.000Z';

type GuestSession = {
  userId: string;
  token: string;
  registrationId: string;
};

type EmailSendBody = {
  id: string;
  sent_at: string;
  recipient: string;
};

type StoredEmailSend = EmailSendBody & {
  registration_id: string;
  created_at: string;
};

type ProofState = {
  users: unknown;
  registrations: unknown;
  company_profiles: unknown;
  company_addresses: unknown;
  legal_representatives: unknown;
  bank_accounts: unknown;
  registration_documents: unknown;
  files: unknown;
  email_sends: unknown;
};

type ExampleRegistrationBody = {
  id: string;
  created_at: string;
  updated_at: string;
  truth_declared_at: string;
  email_send_status: { state: string; last_sent_at: string | null };
  company: {
    cnpj: string;
    legal_name: string;
    trade_name: string | null;
    opening_date: string;
    email: string;
    phone: string;
    website: string | null;
  };
  address: {
    postal_code: string;
    street: string;
    neighborhood: string;
    city: string;
    uf: string;
    complement: string | null;
  };
  legal_representative: {
    full_name: string;
    cpf: string;
    rg: string;
    birth_date: string;
    role: string;
    photo: { id: string };
  };
  bank_account: {
    bank_name: string;
    agency: string;
    account_number: string;
    account_type: string;
    pix_key_type: string | null;
    pix_key: string | null;
  };
  documents: Array<{ document_type: string; file: { id: string } }>;
};

describe('Envio do cadastro por e-mail HTTP (e2e)', () => {
  let app: INestApplication<App>;
  let pool: Pool;
  let passwordHasher: PasswordHasher;
  let passwordHash: string;

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env[EMAIL_RECIPIENT_PROCESS_ENV] = CONFIGURED_RECIPIENT;
    process.env[SMTP_TRANSPORT_PROCESS_ENV] = SMTP_JSON_TRANSPORT;
    delete process.env[EMAIL_SENDER_PROCESS_ENV];
    passwordHasher = new PasswordHasher({ logN: 10 });
    passwordHash = await passwordHasher.hash(PASSWORD);
    app = await createApp(passwordHasher);
    pool = new Pool({ connectionString: DATABASE_URL });
  }, 60_000);

  afterAll(async () => {
    delete process.env[EMAIL_SENDER_PROCESS_ENV];
    delete process.env[SMTP_TRANSPORT_PROCESS_ENV];
    await app.close();
    await pool.end();
    await clearBinaryDirectory();
  }, 60_000);

  beforeEach(async () => {
    await resetProof(pool);
  });

  it('Cenário 1 — Sucesso grava a linha e não altera o cadastro', async () => {
    const guest = await prepareGuestWithExampleRegistration(
      app,
      pool,
      passwordHash,
    );
    const before = await readState(pool);

    const response = await postEmailSend(app, guest.token);

    expect(response.status).toBe(201);
    const created = expectCreatedSend(response.body);
    const sends = await readEmailSends(pool);
    expect(sends).toEqual([
      {
        id: created.id,
        registration_id: guest.registrationId,
        sent_at: created.sent_at,
        recipient: created.recipient,
        created_at: created.sent_at,
      },
    ]);
    expect(withoutEmailSends(await readState(pool))).toEqual(
      withoutEmailSends(before),
    );

    const current = await readOwn(app, guest.token);
    expect(current.status).toBe(200);
    expectExampleRegistration(current.body, {
      state: 'sent',
      last_sent_at: created.sent_at,
    });
  });

  it('Cenário 2 — Reenvio acumula e o mais recente vem primeiro', async () => {
    const guest = await prepareGuestWithExampleRegistration(
      app,
      pool,
      passwordHash,
    );
    const priorId = await insertPriorEmailSend(pool, guest.registrationId);
    const before = await readState(pool);

    const response = await postEmailSend(app, guest.token);

    expect(response.status).toBe(201);
    const created = expectCreatedSend(response.body);
    expect(created.id).not.toBe(priorId);
    expect(Date.parse(created.sent_at)).toBeGreaterThan(
      Date.parse(PRIOR_SENT_INSTANT),
    );

    const history = await request(app.getHttpServer())
      .get('/v1/registrations/me/email-sends')
      .set('Authorization', `Bearer ${guest.token}`);
    expect(history.status).toBe(200);
    expect(history.body).toEqual({
      email_sends: [
        {
          id: created.id,
          sent_at: created.sent_at,
          recipient: created.recipient,
        },
        {
          id: priorId,
          sent_at: PRIOR_SENT_AT,
          recipient: PRIOR_RECIPIENT,
        },
      ],
    });

    const current = await readOwn(app, guest.token);
    expect(current.status).toBe(200);
    expectExampleRegistration(current.body, {
      state: 'sent',
      last_sent_at: created.sent_at,
    });
    expect(withoutEmailSends(await readState(pool))).toEqual(
      withoutEmailSends(before),
    );
    const sends = await readEmailSends(pool);
    expect(sends).toEqual([
      {
        id: created.id,
        registration_id: guest.registrationId,
        sent_at: created.sent_at,
        recipient: created.recipient,
        created_at: created.sent_at,
      },
      {
        id: priorId,
        registration_id: guest.registrationId,
        sent_at: PRIOR_SENT_AT,
        recipient: PRIOR_RECIPIENT,
        created_at: PRIOR_SENT_AT,
      },
    ]);
  });

  it('Cenário 3 — Falha de envio não grava linha', async () => {
    process.env[EMAIL_SENDER_PROCESS_ENV] = FAILING_EMAIL_SENDER;
    let failingApp: INestApplication<App> | undefined;
    try {
      failingApp = await createApp(passwordHasher);
      const guest = await prepareGuestWithExampleRegistration(
        failingApp,
        pool,
        passwordHash,
      );
      const before = await readState(pool);
      const beforeView = await readOwn(failingApp, guest.token);

      const response = await postEmailSend(failingApp, guest.token);

      expect(response.status).toBe(500);
      expect(response.status).not.toBe(201);
      expect(response.body).toEqual({
        error: {
          code: 'email_send_failed',
          message: 'Não foi possível enviar o cadastro.',
        },
      });
      expect(response.body.error).not.toHaveProperty('fields');
      expect(await readState(pool)).toEqual(before);
      expect(await readEmailSends(pool)).toEqual([]);

      const history = await request(failingApp.getHttpServer())
        .get('/v1/registrations/me/email-sends')
        .set('Authorization', `Bearer ${guest.token}`);
      expect(history.status).toBe(200);
      expect(history.body).toEqual({ email_sends: [] });

      const current = await readOwn(failingApp, guest.token);
      expect(current.status).toBe(200);
      expect(current.body).toEqual(beforeView.body);
      expectExampleRegistration(current.body, {
        state: 'not_sent',
        last_sent_at: null,
      });
    } finally {
      delete process.env[EMAIL_SENDER_PROCESS_ENV];
      await failingApp?.close();
    }
  }, 60_000);

  it('Cenário 4 — Sem cadastro não há envio', async () => {
    const guest = await prepareGuestWithoutRegistration(
      app,
      pool,
      passwordHash,
    );
    const before = await readState(pool);

    const response = await postEmailSend(app, guest.token);

    expect(response.status).toBe(404);
    expect(response.status).not.toBe(201);
    expect(response.body).toEqual({
      error: {
        code: 'not_found',
        message: 'Cadastro não encontrado.',
      },
    });
    expect(response.body.error).not.toHaveProperty('fields');
    expect(await readState(pool)).toEqual(before);
    expect(await readEmailSends(pool)).toEqual([]);
  });

  it('Cenário 5 — Sem sessão não envia e a pessoa volta ao login', async () => {
    await prepareExampleRegistration(pool, passwordHash);
    const before = await readState(pool);

    const missing = await request(app.getHttpServer()).post(
      '/v1/registrations/me/email-sends',
    );
    const invalid = await request(app.getHttpServer())
      .post('/v1/registrations/me/email-sends')
      .set('Authorization', 'Bearer invalido');

    for (const response of [missing, invalid]) {
      expect(response.status).toBe(401);
      expect(response.status).not.toBe(201);
      expect(response.body).toEqual({
        error: {
          code: 'unauthenticated',
          message: 'Sessão ausente ou expirada.',
        },
      });
      expect(response.body.error).not.toHaveProperty('fields');
    }
    expect(await readState(pool)).toEqual(before);
    expect(await readEmailSends(pool)).toEqual([]);
  });

  it('Cenário 6 — Corpo JSON ignorado não muda o efeito', async () => {
    const guest = await prepareGuestWithExampleRegistration(
      app,
      pool,
      passwordHash,
    );
    const before = await readState(pool);

    const response = await request(app.getHttpServer())
      .post('/v1/registrations/me/email-sends')
      .set('Authorization', `Bearer ${guest.token}`)
      .set('Content-Type', 'application/json')
      .send({ recipient: IGNORED_RECIPIENT });

    expect(response.status).not.toBe(400);
    expect(response.status).toBe(201);
    const created = expectCreatedSend(response.body);
    expect(created.recipient).not.toBe(IGNORED_RECIPIENT);
    expect(CONFIGURED_RECIPIENT).not.toBe(IGNORED_RECIPIENT);

    const sends = await readEmailSends(pool);
    expect(sends).toEqual([
      {
        id: created.id,
        registration_id: guest.registrationId,
        sent_at: created.sent_at,
        recipient: created.recipient,
        created_at: created.sent_at,
      },
    ]);
    expect(withoutEmailSends(await readState(pool))).toEqual(
      withoutEmailSends(before),
    );

    const current = await readOwn(app, guest.token);
    expect(current.status).toBe(200);
    expectExampleRegistration(current.body, {
      state: 'sent',
      last_sent_at: created.sent_at,
    });
    expect(current.body.company.legal_name).toBe('Padaria Exemplo Ltda');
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

function postEmailSend(application: INestApplication<App>, token: string) {
  return request(application.getHttpServer())
    .post('/v1/registrations/me/email-sends')
    .set('Authorization', `Bearer ${token}`);
}

function readOwn(application: INestApplication<App>, token: string) {
  return request(application.getHttpServer())
    .get('/v1/registrations/me')
    .set('Authorization', `Bearer ${token}`);
}

function expectCreatedSend(body: EmailSendBody): EmailSendBody {
  expect(Object.keys(body).sort()).toEqual(['id', 'recipient', 'sent_at']);
  expect(body.id).toMatch(UUID);
  expect(body.sent_at).toMatch(ISO_Z);
  expect(body.recipient).toBe(CONFIGURED_RECIPIENT);
  return body;
}

function expectExampleRegistration(
  body: ExampleRegistrationBody,
  emailSendStatus: { state: string; last_sent_at: string | null },
): void {
  expect(body.id).toMatch(UUID);
  expect(body.created_at).toBe(RECORDED_AT);
  expect(body.updated_at).toBe(TRUTH_DECLARED_AT);
  expect(body.truth_declared_at).toBe(TRUTH_DECLARED_AT);
  expect(body.email_send_status).toEqual(emailSendStatus);
  expect(body.company).toEqual({
    cnpj: '11222333000181',
    legal_name: 'Padaria Exemplo Ltda',
    trade_name: 'Padaria Exemplo',
    opening_date: '2014-05-12',
    email: 'contato@padariaexemplo.com.br',
    phone: '11987654321',
    website: 'https://padariaexemplo.com.br',
  });
  expect(body.address).toEqual({
    postal_code: '01310100',
    street: 'Avenida Paulista',
    neighborhood: 'Bela Vista',
    city: 'São Paulo',
    uf: 'SP',
    complement: 'Sala 12',
  });
  expect(body.legal_representative).toMatchObject({
    full_name: 'Maria Souza',
    cpf: '52998224725',
    rg: '123456789 SSP/SP',
    birth_date: '1986-09-03',
    role: 'Sócia-administradora',
    photo: { id: PHOTO_FILE_ID },
  });
  expect(body.bank_account).toEqual({
    bank_name: 'Banco do Brasil',
    agency: '1234-5',
    account_number: '123456-7',
    account_type: 'checking',
    pix_key_type: 'email',
    pix_key: 'contato@padariaexemplo.com.br',
  });
  expect(body.documents.map((item) => item.document_type)).toEqual([
    'cnpj_card',
    'company_address_proof',
    'legal_rep_id',
    'bank_proof',
  ]);
  expect(body.documents.map((item) => item.file.id)).toEqual([
    CNPJ_CARD_FILE_ID,
    ADDRESS_PROOF_FILE_ID,
    LEGAL_REP_ID_FILE_ID,
    BANK_PROOF_FILE_ID,
  ]);
  expect([
    body.legal_representative.photo.id,
    ...body.documents.map((item) => item.file.id),
  ]).toEqual([
    PHOTO_FILE_ID,
    CNPJ_CARD_FILE_ID,
    ADDRESS_PROOF_FILE_ID,
    LEGAL_REP_ID_FILE_ID,
    BANK_PROOF_FILE_ID,
  ]);
}

async function prepareGuestWithoutRegistration(
  application: INestApplication<App>,
  pool: Pool,
  passwordHash: string,
): Promise<{ userId: string; token: string }> {
  const userId = await insertGuest(pool, passwordHash);
  const token = await login(application, false);
  return { userId, token };
}

async function prepareGuestWithExampleRegistration(
  application: INestApplication<App>,
  pool: Pool,
  passwordHash: string,
): Promise<GuestSession> {
  const registrationId = await prepareExampleRegistration(pool, passwordHash);
  const token = await login(application, true);
  const user = await pool.query<{ id: string }>(
    `SELECT id FROM users WHERE email = $1`,
    [GUEST_EMAIL],
  );
  return { userId: user.rows[0].id, token, registrationId };
}

async function prepareExampleRegistration(
  pool: Pool,
  passwordHash: string,
): Promise<string> {
  const userId = await insertGuest(pool, passwordHash);
  return insertExampleRegistration(pool, userId);
}

async function login(
  application: INestApplication<App>,
  hasRegistration: boolean,
): Promise<string> {
  const response = await request(application.getHttpServer())
    .post('/v1/auth/login')
    .set('Content-Type', 'application/json')
    .send({ email: GUEST_EMAIL, password: PASSWORD });
  expect(response.status).toBe(200);
  expect(typeof response.body.token).toBe('string');
  expect(response.body.token).not.toBe('');
  expect(response.body.has_registration).toBe(hasRegistration);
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
    await writeFile(
      `${registrationBinaryDirectory()}/${storageKey}`,
      Buffer.alloc(file.size_bytes, file.id === CNPJ_CARD_FILE_ID ? 9 : 1),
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

async function insertPriorEmailSend(
  pool: Pool,
  registrationId: string,
): Promise<string> {
  const result = await pool.query<{ id: string }>(
    `INSERT INTO email_sends (registration_id, sent_at, recipient, created_at)
     VALUES ($1, $2, $3, $2)
     RETURNING id`,
    [registrationId, PRIOR_SENT_AT, PRIOR_RECIPIENT],
  );
  return result.rows[0].id;
}

async function readEmailSends(pool: Pool): Promise<StoredEmailSend[]> {
  const result = await pool.query<{
    id: string;
    registration_id: string;
    sent_at: Date;
    recipient: string;
    created_at: Date;
  }>(
    `SELECT id, registration_id, sent_at, recipient, created_at
     FROM email_sends
     ORDER BY sent_at DESC, id`,
  );
  return result.rows.map((row) => ({
    id: row.id,
    registration_id: row.registration_id,
    sent_at: row.sent_at.toISOString(),
    recipient: row.recipient,
    created_at: row.created_at.toISOString(),
  }));
}

async function readState(pool: Pool): Promise<ProofState> {
  const result = await pool.query<{ state: ProofState }>(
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

function withoutEmailSends(
  state: ProofState,
): Omit<ProofState, 'email_sends'> {
  const cadastro = { ...state };
  delete cadastro.email_sends;
  return cadastro;
}
