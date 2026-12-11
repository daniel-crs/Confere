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
  FAILING_REGISTRATION_WRITER,
  REGISTRATION_WRITER_PROCESS_ENV,
} from '../src/registration/registration.writer.js';
import { clearIssuedSessions } from '../src/session/issued-session.js';

const DATABASE_URL =
  'postgres://confere:confere@localhost:5432/confere_edicao_prova';
const GUEST_EMAIL = 'convidado@exemplo.com';
const OTHER_EMAIL = 'outro@exemplo.com';
const PASSWORD = 'senha-exemplo';
const EXAMPLE_CNPJ = '11222333000181';
const EXAMPLE_CPF = '52998224725';
const OTHER_CNPJ = '33444555000199';
const OTHER_CPF = '11144477735';
const SENT_AT = '2026-11-21T15:30:00.000Z';
const SENT_RECIPIENT = 'equipe@zello.example';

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

const EXAMPLE_FILE_IDS = [
  PHOTO_FILE_ID,
  CNPJ_CARD_FILE_ID,
  ADDRESS_PROOF_FILE_ID,
  LEGAL_REP_ID_FILE_ID,
  BANK_PROOF_FILE_ID,
];

type ExampleFile = {
  field: string;
  filename: string;
  mimeType: string;
  content: Buffer;
};

type PutOptions = {
  authorization?: string | false;
  fields?: Record<string, string>;
  omit?: string[];
  files?: ExampleFile[];
};

type GuestSession = {
  userId: string;
  token: string;
  registrationId: string;
};

type FieldError = {
  name: string;
  message: string;
};

describe('Edição do cadastro HTTP (e2e)', () => {
  let app: INestApplication<App>;
  let pool: Pool;
  let passwordHasher: PasswordHasher;
  let passwordHash: string;

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    delete process.env[REGISTRATION_WRITER_PROCESS_ENV];
    passwordHasher = new PasswordHasher({ logN: 10 });
    passwordHash = await passwordHasher.hash(PASSWORD);
    app = await createApp(passwordHasher);
    pool = new Pool({ connectionString: DATABASE_URL });
  }, 60_000);

  afterAll(async () => {
    delete process.env[REGISTRATION_WRITER_PROCESS_ENV];
    await app.close();
    await pool.end();
    await clearBinaryDirectory();
  }, 60_000);

  beforeEach(async () => {
    await resetProof(pool);
  });

  it('Cenário 4 — Declaração ausente não persiste a edição', async () => {
    const guest = await prepareGuestWithExampleRegistration(
      app,
      pool,
      passwordHash,
    );
    const before = await readState(pool);
    const cases: PutOptions[] = [
      { omit: ['truth_declared'] },
      { fields: { truth_declared: 'false' } },
      { fields: { truth_declared: 'yes' } },
    ];

    for (const options of cases) {
      const response = await putRegistration(app, guest.token, options);

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('validation_error');
      expect(response.body.error.message).toBe('Há campos inválidos.');
      expect(response.body.error.fields).toEqual(
        expect.arrayContaining([
          {
            name: 'truth_declared',
            message: 'A declaração de veracidade é obrigatória.',
          },
        ]),
      );
      expect(await readState(pool)).toEqual(before);
    }

    const current = await readOwn(app, guest.token);
    expectExampleRegistration(current.body);
  });

  it('Cenário 5 — Arquivo omitido permanece; arquivo enviado substitui', async () => {
    const guest = await prepareGuestWithExampleRegistration(
      app,
      pool,
      passwordHash,
    );
    const updatedCard = Buffer.from('%PDF-1.4\ncartao-cnpj-atualizado\n');

    const response = await putRegistration(app, guest.token, {
      files: [
        {
          field: 'documents.cnpj_card',
          filename: 'cartao-cnpj-atualizado.pdf',
          mimeType: 'application/pdf',
          content: updatedCard,
        },
      ],
    });

    expect(response.status).toBe(200);
    expect(response.body.id).toBe(guest.registrationId);
    expect(response.body.created_at).toBe(RECORDED_AT);
    expect(response.body.updated_at).toMatch(ISO_Z);
    expect(response.body.truth_declared_at).toMatch(ISO_Z);
    expect(response.body.updated_at).not.toBe(TRUTH_DECLARED_AT);
    expect(response.body.truth_declared_at).not.toBe(TRUTH_DECLARED_AT);
    const card = documentFile(response.body, 'cnpj_card');
    expect(card.id).toMatch(UUID);
    expect(card.id).not.toBe(CNPJ_CARD_FILE_ID);
    expect(card.original_filename).toBe('cartao-cnpj-atualizado.pdf');
    expect(card.mime_type).toBe('application/pdf');
    expect(card.size_bytes).toBe(updatedCard.length);
    expect(card.download_path).toBe(`/v1/files/${card.id}`);
    expect(response.body.legal_representative.photo.id).toBe(PHOTO_FILE_ID);
    expect(documentFile(response.body, 'company_address_proof').id).toBe(
      ADDRESS_PROOF_FILE_ID,
    );
    expect(documentFile(response.body, 'legal_rep_id').id).toBe(
      LEGAL_REP_ID_FILE_ID,
    );
    expect(documentFile(response.body, 'bank_proof').id).toBe(
      BANK_PROOF_FILE_ID,
    );

    const replaced = await request(app.getHttpServer())
      .get(`/v1/files/${CNPJ_CARD_FILE_ID}`)
      .set('Authorization', `Bearer ${guest.token}`);
    expect(replaced.status).toBe(404);
    expect(replaced.body).toEqual({
      error: {
        code: 'not_found',
        message: 'Arquivo não encontrado.',
      },
    });
    expect(replaced.body.error).not.toHaveProperty('fields');

    const downloaded = await downloadFile(app, guest.token, card.id);
    expect(downloaded.status).toBe(200);
    expect(downloaded.headers['content-type']).toMatch(/^application\/pdf/);
    expect(downloaded.headers['content-disposition']).toBe(
      'attachment; filename="cartao-cnpj-atualizado.pdf"',
    );
    expect(downloaded.body).toEqual(updatedCard);

    const remaining = await pool.query<{ id: string }>(
      `SELECT id FROM files WHERE id = ANY($1::uuid[])`,
      [EXAMPLE_FILE_IDS],
    );
    expect(remaining.rows.map((row) => row.id).sort()).toEqual(
      [
        PHOTO_FILE_ID,
        ADDRESS_PROOF_FILE_ID,
        LEGAL_REP_ID_FILE_ID,
        BANK_PROOF_FILE_ID,
      ].sort(),
    );
  });

  it('Cenário 6 — Histórico de envios permanece após edição', async () => {
    const guest = await prepareGuestWithExampleRegistration(
      app,
      pool,
      passwordHash,
    );
    const sendsBefore = await readEmailSends(pool);

    const response = await putRegistration(app, guest.token);
    const history = await request(app.getHttpServer())
      .get('/v1/registrations/me/email-sends')
      .set('Authorization', `Bearer ${guest.token}`);
    const sendsAfter = await readEmailSends(pool);

    expect(response.status).toBe(200);
    expect(response.body.email_send_status).toEqual({
      state: 'sent',
      last_sent_at: SENT_AT,
    });
    expect(response.body.created_at).toBe(RECORDED_AT);
    expect(history.status).toBe(200);
    expect(history.body.email_sends).toEqual([
      {
        id: sendsBefore[0].id,
        sent_at: SENT_AT,
        recipient: SENT_RECIPIENT,
      },
    ]);
    expect(sendsAfter).toEqual(sendsBefore);
  });

  it('Cenário 7 — PUT sem sessão', async () => {
    const guest = await prepareGuestWithExampleRegistration(
      app,
      pool,
      passwordHash,
    );
    const before = await readState(pool);

    const missing = await putRegistration(app, undefined, {
      authorization: false,
    });
    const invalid = await putRegistration(app, undefined, {
      authorization: 'Bearer invalido',
    });

    for (const response of [missing, invalid]) {
      expect(response.status).toBe(401);
      expect(response.status).not.toBe(200);
      expect(response.body).toEqual({
        error: {
          code: 'unauthenticated',
          message: 'Sessão ausente ou expirada.',
        },
      });
      expect(response.body.error).not.toHaveProperty('fields');
    }
    expect(await readState(pool)).toEqual(before);
    expectExampleRegistration((await readOwn(app, guest.token)).body);
  });

  it('Cenário 8 — PUT sem cadastro', async () => {
    const guest = await prepareGuestWithoutRegistration(
      app,
      pool,
      passwordHash,
    );
    const before = await readState(pool);

    const response = await putRegistration(app, guest.token);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: {
        code: 'not_found',
        message: 'Cadastro não encontrado.',
      },
    });
    expect(response.body.error).not.toHaveProperty('fields');
    expect(await readState(pool)).toEqual(before);
    expect(await registrationCount(pool)).toBe(0);
  });

  it('Cenário 9 — PUT inválido não substitui o salvo', async () => {
    const guest = await prepareGuestWithExampleRegistration(
      app,
      pool,
      passwordHash,
    );
    const before = await readState(pool);
    const cases: PutOptions[] = [
      { fields: { 'company.legal_name': '' } },
      { omit: ['company.legal_name'] },
    ];

    for (const options of cases) {
      const response = await putRegistration(app, guest.token, options);
      expectInvalidField(response, {
        name: 'company.legal_name',
        message: 'Campo obrigatório.',
      });
      expect(await readState(pool)).toEqual(before);
    }

    const current = await readOwn(app, guest.token);
    expect(current.status).toBe(200);
    expect(current.body.company.legal_name).toBe('Padaria Exemplo Ltda');
    expect(current.body.updated_at).toBe(TRUTH_DECLARED_AT);
    expect(current.body.truth_declared_at).toBe(TRUTH_DECLARED_AT);
    expect(current.body.created_at).toBe(RECORDED_AT);
  });

  it('Cenário 10 — CNPJ ou CPF deste cadastro são válidos; de outro cadastro conflita', async () => {
    const guest = await prepareGuestWithExampleRegistration(
      app,
      pool,
      passwordHash,
    );
    await insertOtherRegistration(pool, passwordHash);

    const own = await putRegistration(app, guest.token);

    expect(own.status).toBe(200);
    expect(own.status).not.toBe(409);
    expect(own.body.company.cnpj).toBe(EXAMPLE_CNPJ);
    expect(own.body.legal_representative.cpf).toBe(EXAMPLE_CPF);
    expect(own.body.id).toBe(guest.registrationId);
    expect(own.body.created_at).toBe(RECORDED_AT);
    expect(documentFile(own.body, 'cnpj_card').id).toBe(CNPJ_CARD_FILE_ID);

    const conflict = await putRegistration(app, guest.token, {
      fields: { 'company.cnpj': OTHER_CNPJ },
    });

    expect(conflict.status).toBe(409);
    expect(conflict.body).toEqual({
      error: {
        code: 'cnpj_conflict',
        message: 'Este CNPJ já está vinculado a outro cadastro.',
        fields: [
          {
            name: 'company.cnpj',
            message: 'Este CNPJ já está vinculado a outro cadastro.',
          },
        ],
      },
    });

    const current = await readOwn(app, guest.token);
    expect(current.status).toBe(200);
    expect(current.body.company.cnpj).toBe(EXAMPLE_CNPJ);
  });

  it('Cenário 11 — Falha ao persistir não substitui o salvo', async () => {
    process.env[REGISTRATION_WRITER_PROCESS_ENV] = FAILING_REGISTRATION_WRITER;
    let failingApp: INestApplication<App> | undefined;
    try {
      failingApp = await createApp(passwordHasher);
      const guest = await prepareGuestWithExampleRegistration(
        failingApp,
        pool,
        passwordHash,
      );
      const before = await readState(pool);

      const response = await putRegistration(failingApp, guest.token);

      expect(response.status).toBe(500);
      expect(response.body).toEqual({
        error: {
          code: 'persist_failed',
          message: 'Não foi possível salvar o cadastro.',
        },
      });
      expect(response.body.error).not.toHaveProperty('fields');
      expect(await readState(pool)).toEqual(before);
      const current = await readOwn(failingApp, guest.token);
      expectExampleRegistration(current.body);
      expect(current.body.email_send_status).toEqual({
        state: 'sent',
        last_sent_at: SENT_AT,
      });
      expect(documentFile(current.body, 'cnpj_card').id).toBe(
        CNPJ_CARD_FILE_ID,
      );
    } finally {
      delete process.env[REGISTRATION_WRITER_PROCESS_ENV];
      await failingApp?.close();
    }
  }, 60_000);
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
  await insertEmailSend(pool, registrationId);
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

function putRegistration(
  application: INestApplication<App>,
  token: string | undefined,
  options: PutOptions = {},
) {
  const fields = { ...exampleFields(), ...options.fields };
  for (const name of options.omit ?? []) {
    delete fields[name];
  }
  const call = request(application.getHttpServer()).put(
    '/v1/registrations/me',
  );
  if (typeof options.authorization === 'string') {
    call.set('Authorization', options.authorization);
  } else if (options.authorization !== false && token !== undefined) {
    call.set('Authorization', `Bearer ${token}`);
  }
  for (const [name, value] of Object.entries(fields)) {
    call.field(name, value);
  }
  for (const file of options.files ?? []) {
    call.attach(file.field, file.content, {
      filename: file.filename,
      contentType: file.mimeType,
    });
  }
  return call;
}

function exampleFields(): Record<string, string> {
  return {
    'company.cnpj': '11.222.333/0001-81',
    'company.legal_name': 'Padaria Exemplo Ltda',
    'company.trade_name': 'Padaria Exemplo',
    'company.opening_date': '2014-05-12',
    'company.email': 'contato@padariaexemplo.com.br',
    'company.phone': '11987654321',
    'company.website': 'https://padariaexemplo.com.br',
    'address.postal_code': '01310-100',
    'address.street': 'Avenida Paulista',
    'address.neighborhood': 'Bela Vista',
    'address.city': 'São Paulo',
    'address.uf': 'SP',
    'address.complement': 'Sala 12',
    'legal_representative.full_name': 'Maria Souza',
    'legal_representative.cpf': '529.982.247-25',
    'legal_representative.rg': '123456789 SSP/SP',
    'legal_representative.birth_date': '1986-09-03',
    'legal_representative.role': 'Sócia-administradora',
    'bank_account.bank_name': 'Banco do Brasil',
    'bank_account.agency': '1234-5',
    'bank_account.account_number': '123456-7',
    'bank_account.account_type': 'checking',
    'bank_account.pix_key_type': 'email',
    'bank_account.pix_key': 'contato@padariaexemplo.com.br',
    truth_declared: 'true',
  };
}

function readOwn(application: INestApplication<App>, token: string) {
  return request(application.getHttpServer())
    .get('/v1/registrations/me')
    .set('Authorization', `Bearer ${token}`);
}

function downloadFile(
  application: INestApplication<App>,
  token: string,
  fileId: string,
) {
  return request(application.getHttpServer())
    .get(`/v1/files/${fileId}`)
    .set('Authorization', `Bearer ${token}`)
    .buffer(true)
    .parse((res, callback) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
      res.on('end', () => callback(null, Buffer.concat(chunks)));
    });
}

function expectExampleRegistration(body: {
  id: string;
  created_at: string;
  updated_at: string;
  truth_declared_at: string;
  company: { cnpj: string; legal_name: string };
  legal_representative: { cpf: string; photo: { id: string } };
  documents: Array<{ document_type: string; file: { id: string } }>;
  email_send_status: { state: string; last_sent_at: string | null };
}): void {
  expect(body.id).toMatch(UUID);
  expect(body.created_at).toBe(RECORDED_AT);
  expect(body.updated_at).toBe(TRUTH_DECLARED_AT);
  expect(body.truth_declared_at).toBe(TRUTH_DECLARED_AT);
  expect(body.company).toMatchObject({
    cnpj: EXAMPLE_CNPJ,
    legal_name: 'Padaria Exemplo Ltda',
  });
  expect(body.legal_representative.cpf).toBe(EXAMPLE_CPF);
  expect(body.legal_representative.photo.id).toBe(PHOTO_FILE_ID);
  expect(body.documents.map((item) => item.file.id)).toEqual([
    CNPJ_CARD_FILE_ID,
    ADDRESS_PROOF_FILE_ID,
    LEGAL_REP_ID_FILE_ID,
    BANK_PROOF_FILE_ID,
  ]);
  expect(body.email_send_status).toEqual({
    state: 'sent',
    last_sent_at: SENT_AT,
  });
}

function documentFile(
  body: {
    documents: Array<{
      document_type: string;
      file: {
        id: string;
        mime_type: string;
        size_bytes: number;
        original_filename: string;
        download_path: string;
      };
    }>;
  },
  documentType: string,
) {
  const document = body.documents.find(
    (item) => item.document_type === documentType,
  );
  expect(document).toBeDefined();
  return document!.file;
}

function expectInvalidField(
  response: {
    status: number;
    body: { error: { code: string; message: string; fields: FieldError[] } };
  },
  field: FieldError,
): void {
  expect(response.status).toBe(400);
  expect(response.body.error.code).toBe('validation_error');
  expect(response.body.error.message).toBe('Há campos inválidos.');
  expect(response.body.error.fields).toEqual(expect.arrayContaining([field]));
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

async function insertEmailSend(
  pool: Pool,
  registrationId: string,
): Promise<void> {
  await pool.query(
    `INSERT INTO email_sends (registration_id, sent_at, recipient, created_at)
     VALUES ($1, $2, $3, $2)`,
    [registrationId, SENT_AT, SENT_RECIPIENT],
  );
}

async function insertOtherRegistration(
  pool: Pool,
  passwordHash: string,
): Promise<void> {
  const user = await pool.query<{ id: string }>(
    `INSERT INTO users (email, password_hash)
     VALUES ($1, $2)
     RETURNING id`,
    [OTHER_EMAIL, passwordHash],
  );
  const recordedAt = '2026-02-01T12:00:00.000Z';
  const photoId = randomUUID();
  const cardId = randomUUID();
  await pool.query(
    `INSERT INTO files (
       id, storage_key, mime_type, size_bytes, original_filename,
       created_at, updated_at
     )
     VALUES
       ($1, $2, 'image/jpeg', 4, 'foto.jpg', $4, $4),
       ($3, $5, 'application/pdf', 4, 'cartao-cnpj.pdf', $4, $4)`,
    [photoId, randomUUID(), cardId, recordedAt, randomUUID()],
  );
  const registration = await pool.query<{ id: string }>(
    `INSERT INTO registrations (user_id, truth_declared_at, created_at, updated_at)
     VALUES ($1, $2, $2, $2)
     RETURNING id`,
    [user.rows[0].id, recordedAt],
  );
  const registrationId = registration.rows[0].id;
  await pool.query(
    `INSERT INTO company_profiles (
       registration_id, cnpj, legal_name, trade_name, opening_date,
       email, phone, website, created_at, updated_at
     )
     VALUES (
       $1, $2, 'Outra Empresa Ltda', NULL, '2020-01-01',
       'outra@exemplo.com', '11999999999', NULL, $3, $3
     )`,
    [registrationId, OTHER_CNPJ, recordedAt],
  );
  await pool.query(
    `INSERT INTO company_addresses (
       registration_id, postal_code, street, neighborhood, city, uf,
       complement, created_at, updated_at
     )
     VALUES (
       $1, '01310100', 'Rua Outra', 'Centro', 'São Paulo', 'SP',
       NULL, $2, $2
     )`,
    [registrationId, recordedAt],
  );
  await pool.query(
    `INSERT INTO legal_representatives (
       registration_id, photo_file_id, full_name, cpf, rg, birth_date, role,
       created_at, updated_at
     )
     VALUES (
       $1, $2, 'Outra Pessoa', $3, 'RG 1', '1990-01-01', 'Sócia', $4, $4
     )`,
    [registrationId, photoId, OTHER_CPF, recordedAt],
  );
  await pool.query(
    `INSERT INTO bank_accounts (
       registration_id, bank_name, agency, account_number, account_type,
       pix_key_type, pix_key, created_at, updated_at
     )
     VALUES (
       $1, 'Banco Outro', '0001', '12345-6', 'checking', NULL, NULL, $2, $2
     )`,
    [registrationId, recordedAt],
  );
  await pool.query(
    `INSERT INTO registration_documents (
       registration_id, document_type, file_id, created_at, updated_at
     )
     VALUES ($1, 'cnpj_card', $2, $3, $3)`,
    [registrationId, cardId, recordedAt],
  );
}

async function readEmailSends(
  pool: Pool,
): Promise<Array<{ id: string; sent_at: string; recipient: string }>> {
  const result = await pool.query<{
    id: string;
    sent_at: Date;
    recipient: string;
  }>(
    `SELECT id, sent_at, recipient
     FROM email_sends
     ORDER BY sent_at DESC, id`,
  );
  return result.rows.map((row) => ({
    id: row.id,
    sent_at: row.sent_at.toISOString(),
    recipient: row.recipient,
  }));
}

async function registrationCount(pool: Pool): Promise<number> {
  const result = await pool.query<{ count: number }>(
    `SELECT count(*)::int AS count FROM registrations`,
  );
  return result.rows[0].count;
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
