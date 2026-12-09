import { randomUUID } from 'node:crypto';
import { type INestApplication } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import {
  FAILING_REGISTRATION_WRITER,
  REGISTRATION_WRITER_PROCESS_ENV,
} from '../src/registration/registration.writer.js';
import { clearIssuedSessions } from '../src/session/issued-session.js';

const DATABASE_URL =
  'postgres://confere:confere@localhost:5432/confere_cadastro_prova';
const GUEST_EMAIL = 'convidado@exemplo.com';
const OTHER_EMAIL = 'outro@exemplo.com';
const PASSWORD = 'senha-exemplo';
const EXAMPLE_CNPJ = '11222333000181';
const EXAMPLE_CPF = '52998224725';
const OTHER_CNPJ = '99888777000155';
const OTHER_CPF = '11144477735';

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ISO_Z = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

const PAULISTA = {
  postal_code: '01310100',
  street: 'Avenida Paulista',
  neighborhood: 'Bela Vista',
  city: 'São Paulo',
  uf: 'SP',
};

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

const DOCUMENT_FILES = [
  {
    document_type: 'cnpj_card',
    field: 'documents.cnpj_card',
    filename: 'cartao-cnpj.pdf',
    mimeType: 'application/pdf',
    content: Buffer.from('cnpj'),
  },
  {
    document_type: 'company_address_proof',
    field: 'documents.company_address_proof',
    filename: 'comprovante-endereco.pdf',
    mimeType: 'application/pdf',
    content: Buffer.from('endereco'),
  },
  {
    document_type: 'legal_rep_id',
    field: 'documents.legal_rep_id',
    filename: 'identidade.png',
    mimeType: 'image/png',
    content: Buffer.from('rg'),
  },
  {
    document_type: 'bank_proof',
    field: 'documents.bank_proof',
    filename: 'comprovante-bancario.jpg',
    mimeType: 'image/jpeg',
    content: Buffer.from('banco'),
  },
] as const;

type FieldError = {
  name: string;
  message: string;
};

type ExampleFile = {
  field: string;
  filename: string;
  mimeType: string;
  content: Buffer;
};

type PostOptions = {
  authorization?: string | false;
  fields?: Record<string, string>;
  omit?: string[];
  files?: ExampleFile[];
  omitFiles?: string[];
};

type GuestSession = {
  userId: string;
  token: string;
  state: unknown;
};

type SavedCounts = {
  registrations: number;
  company_profiles: number;
  company_addresses: number;
  legal_representatives: number;
  bank_accounts: number;
  registration_documents: number;
  files: number;
  email_sends: number;
  users: number;
};

describe('Cadastro HTTP (e2e)', () => {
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
  }, 60_000);

  beforeEach(async () => {
    await resetProof(pool);
  });

  it('Cenário 21 — GET do cadastro quando não há cadastro', async () => {
    const guest = await prepareGuest(app, pool, passwordHash);

    const response = await request(app.getHttpServer())
      .get('/v1/registrations/me')
      .set('Authorization', `Bearer ${guest.token}`);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: {
        code: 'not_found',
        message: 'Cadastro não encontrado.',
      },
    });
    expect(await readState(pool)).toEqual(guest.state);
  });

  it('Cenário 22 — GET do cadastro sem sessão', async () => {
    const guest = await prepareGuest(app, pool, passwordHash);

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
    }
    expect(await readState(pool)).toEqual(guest.state);
  });

  it('Cenário 23 — GET do CEP com retorno', async () => {
    const guest = await prepareGuest(app, pool, passwordHash);

    const response = await request(app.getHttpServer())
      .get('/v1/postal-codes/01310100')
      .set('Authorization', `Bearer ${guest.token}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(PAULISTA);
    expect(collectKeys(response.body)).not.toContain('complement');
    expect(await readState(pool)).toEqual(guest.state);

    await resetProof(pool);
    const registered = await prepareGuest(app, pool, passwordHash);
    await pool.query(
      `INSERT INTO registrations (user_id, truth_declared_at)
       VALUES ($1, TIMESTAMPTZ '2026-01-15T12:00:00.000Z')`,
      [registered.userId],
    );
    const before = await readRegistration(pool, registered.userId);

    const again = await request(app.getHttpServer())
      .get('/v1/postal-codes/01310100')
      .set('Authorization', `Bearer ${registered.token}`);

    expect(again.status).toBe(200);
    expect(again.body).toEqual(PAULISTA);
    expect(await readRegistration(pool, registered.userId)).toEqual(before);
  });

  it('Cenário 24 — GET do CEP sem retorno, path inválido ou sem sessão', async () => {
    const guest = await prepareGuest(app, pool, passwordHash);

    const missing = await request(app.getHttpServer())
      .get('/v1/postal-codes/00000000')
      .set('Authorization', `Bearer ${guest.token}`);

    expect(missing.status).toBe(404);
    expect(missing.body).toEqual({
      error: {
        code: 'not_found',
        message: 'CEP não encontrado.',
      },
    });
    expect(await readState(pool)).toEqual(guest.state);

    for (const postalCode of ['01310-100', '123']) {
      const invalid = await request(app.getHttpServer())
        .get(`/v1/postal-codes/${postalCode}`)
        .set('Authorization', `Bearer ${guest.token}`);
      expectValidation(invalid, [
        { name: 'postal_code', message: 'CEP inválido.' },
      ]);
    }

    const unauthenticated = await request(app.getHttpServer()).get(
      '/v1/postal-codes/01310100',
    );
    expect(unauthenticated.status).toBe(401);
    expect(unauthenticated.body).toEqual({
      error: {
        code: 'unauthenticated',
        message: 'Sessão ausente ou expirada.',
      },
    });
    expect(await readState(pool)).toEqual(guest.state);
  });

  it('Cenário 25 — POST grava o agregado de exemplo', async () => {
    const guest = await prepareGuest(app, pool, passwordHash);
    const usersBefore = await countUsers(pool);

    const response = await postRegistration(app, guest.token);
    const body = response.body;

    expect(response.status).toBe(201);
    expect(body.id).toMatch(UUID);
    expect(body.created_at).toBe(body.updated_at);
    expect(body.created_at).toMatch(ISO_Z);
    expect(body.truth_declared_at).toMatch(ISO_Z);
    expect(body.truth_declared_at).not.toBe('');
    expect(body.email_send_status).toEqual({
      state: 'not_sent',
      last_sent_at: null,
    });
    expect(body.company).toEqual({
      cnpj: EXAMPLE_CNPJ,
      legal_name: 'Padaria Exemplo Ltda',
      trade_name: 'Padaria Exemplo',
      opening_date: '2014-05-12',
      email: 'contato@padariaexemplo.com.br',
      phone: '11987654321',
      website: 'https://padariaexemplo.com.br',
    });
    expect(body.address).toEqual({
      ...PAULISTA,
      complement: 'Sala 12',
    });
    expect(body.legal_representative).toMatchObject({
      full_name: 'Maria Souza',
      cpf: EXAMPLE_CPF,
      rg: '123456789 SSP/SP',
      birth_date: '1986-09-03',
      role: 'Sócia-administradora',
    });
    expectPublishedFile(body.legal_representative.photo, {
      mimeType: 'image/jpeg',
      filename: 'foto-3x4.jpg',
      sizeBytes: Buffer.from('foto').length,
    });
    expect(body.bank_account).toEqual({
      bank_name: 'Banco do Brasil',
      agency: '1234-5',
      account_number: '123456-7',
      account_type: 'checking',
      pix_key_type: 'email',
      pix_key: 'contato@padariaexemplo.com.br',
    });
    expect(body.documents).toHaveLength(4);
    DOCUMENT_FILES.forEach((document, index) => {
      expect(body.documents[index].document_type).toBe(document.document_type);
      expectPublishedFile(body.documents[index].file, {
        mimeType: document.mimeType,
        filename: document.filename,
        sizeBytes: document.content.length,
      });
    });
    const keys = collectKeys(body);
    for (const key of FORBIDDEN_KEYS) {
      expect(keys).not.toContain(key);
    }
    await expectSavedRegistration(pool, guest.userId);
    expect(await countUsers(pool)).toBe(usersBefore);
  });

  it('Cenário 26 — POST sem opcionais grava null', async () => {
    const omittedGuest = await prepareGuest(app, pool, passwordHash);
    const omitted = await postRegistration(app, omittedGuest.token, {
      omit: [
        'company.trade_name',
        'company.website',
        'address.complement',
        'bank_account.pix_key_type',
        'bank_account.pix_key',
      ],
    });

    expect(omitted.status).toBe(201);
    expectNullOptionals(omitted.body);
    await expectSavedRegistration(pool, omittedGuest.userId);
    await expectNullPix(pool, omittedGuest.userId);

    const emptyGuest = await prepareGuest(app, pool, passwordHash);
    const empty = await postRegistration(app, emptyGuest.token, {
      fields: {
        'company.trade_name': '',
        'company.website': '',
        'address.complement': '',
        'bank_account.pix_key_type': '',
        'bank_account.pix_key': '',
      },
    });

    expect(empty.status).toBe(201);
    expectNullOptionals(empty.body);
    await expectSavedRegistration(pool, emptyGuest.userId);
    await expectNullPix(pool, emptyGuest.userId);
  });

  it('Cenário 27 — POST normaliza espaços e UF', async () => {
    const guest = await prepareGuest(app, pool, passwordHash);
    const accepted = await postRegistration(app, guest.token, {
      fields: {
        'company.legal_name': '  Padaria Exemplo Ltda  ',
        'address.uf': 'sp',
      },
    });

    expect(accepted.status).toBe(201);
    expect(accepted.body.company.legal_name).toBe('Padaria Exemplo Ltda');
    expect(accepted.body.address.uf).toBe('SP');
    await expectSavedRegistration(pool, guest.userId);

    const blankGuest = await prepareGuest(app, pool, passwordHash);
    const rejected = await postRegistration(app, blankGuest.token, {
      fields: { 'company.legal_name': '   ' },
    });

    expectValidation(rejected, [
      { name: 'company.legal_name', message: 'Campo obrigatório.' },
    ]);
    expect(await readState(pool)).toEqual(blankGuest.state);
  });

  it('Cenário 28 — POST aceita foto PDF dentro do tamanho', async () => {
    const guest = await prepareGuest(app, pool, passwordHash);
    const photo = Buffer.alloc(10_485_760, 1);

    const response = await postRegistration(app, guest.token, {
      files: [
        {
          field: 'legal_representative.photo',
          filename: 'foto-3x4.pdf',
          mimeType: 'application/pdf',
          content: photo,
        },
      ],
    });

    expect(response.status).toBe(201);
    expect(response.body.legal_representative.photo.mime_type).toBe(
      'application/pdf',
    );
    expect(response.body.legal_representative.photo.original_filename).toBe(
      'foto-3x4.pdf',
    );
    expect(response.body.legal_representative.photo.size_bytes).toBe(
      10_485_760,
    );
    await expectSavedRegistration(pool, guest.userId);
  }, 120_000);

  it('Cenário 29 — POST sem declaração não grava', async () => {
    const guest = await prepareGuest(app, pool, passwordHash);
    const cases: PostOptions[] = [
      { fields: { truth_declared: 'false' } },
      { omit: ['truth_declared'] },
      { fields: { truth_declared: 'yes' } },
    ];

    for (const options of cases) {
      const response = await postRegistration(app, guest.token, options);
      expectValidation(response, [
        {
          name: 'truth_declared',
          message: 'A declaração de veracidade é obrigatória.',
        },
      ]);
      expect(await readState(pool)).toEqual(guest.state);
    }
  });

  it('Cenário 30 — POST recusa campo inválido', async () => {
    const guest = await prepareGuest(app, pool, passwordHash);
    const both = await postRegistration(app, guest.token, {
      fields: { 'company.cnpj': '', 'company.email': 'sem-arroba' },
    });

    expectValidation(both, [
      { name: 'company.cnpj', message: 'Campo obrigatório.' },
      { name: 'company.email', message: 'E-mail inválido.' },
    ]);
    expect(await readState(pool)).toEqual(guest.state);

    const cases = [
      ['company.cnpj', '123', 'CNPJ inválido.'],
      ['legal_representative.cpf', '123', 'CPF inválido.'],
      ['address.postal_code', '123', 'CEP inválido.'],
      ['company.opening_date', '12-05-2014', 'Data inválida.'],
      ['address.uf', 'SPP', 'UF inválida.'],
      ['bank_account.account_type', 'corrente', 'Valor inválido.'],
    ] as const;
    for (const [name, value, message] of cases) {
      const response = await postRegistration(app, guest.token, {
        fields: { [name]: value },
      });
      expectValidation(response, [{ name, message }]);
      expect(response.status).not.toBe(201);
      expect(response.status).not.toBe(409);
      expect(await readState(pool)).toEqual(guest.state);
    }
  });

  it('Cenário 31 — POST recusa arquivo ausente, tipo, vazio ou acima de 10 MB', async () => {
    const guest = await prepareGuest(app, pool, passwordHash);
    const cases: Array<{ options: PostOptions; field: FieldError }> = [
      {
        options: { omitFiles: ['legal_representative.photo'] },
        field: {
          name: 'legal_representative.photo',
          message: 'Arquivo obrigatório.',
        },
      },
      {
        options: { omitFiles: ['documents.bank_proof'] },
        field: {
          name: 'documents.bank_proof',
          message: 'Arquivo obrigatório.',
        },
      },
      {
        options: {
          files: [
            {
              field: 'documents.cnpj_card',
              filename: 'cartao-cnpj.pdf',
              mimeType: 'text/plain',
              content: Buffer.from('texto'),
            },
          ],
        },
        field: {
          name: 'documents.cnpj_card',
          message: 'O arquivo deve ser PDF, JPG ou PNG.',
        },
      },
      {
        options: {
          files: [
            {
              field: 'documents.bank_proof',
              filename: 'comprovante-bancario.jpg',
              mimeType: 'image/jpeg',
              content: Buffer.alloc(0),
            },
          ],
        },
        field: {
          name: 'documents.bank_proof',
          message: 'Arquivo vazio.',
        },
      },
      {
        options: {
          files: [
            {
              field: 'documents.legal_rep_id',
              filename: 'identidade.png',
              mimeType: 'image/png',
              content: Buffer.alloc(10_485_761, 1),
            },
          ],
        },
        field: {
          name: 'documents.legal_rep_id',
          message: 'O arquivo excede 10 MB.',
        },
      },
    ];

    for (const item of cases) {
      const response = await postRegistration(app, guest.token, item.options);
      expectValidation(response, [item.field]);
      expect(await readState(pool)).toEqual(guest.state);
    }
  }, 120_000);

  it('Cenário 32 — POST recusa PIX pela metade e parte desconhecida', async () => {
    const guest = await prepareGuest(app, pool, passwordHash);
    const half = await postRegistration(app, guest.token, {
      omit: ['bank_account.pix_key'],
    });

    expect(half.status).toBe(400);
    expect(half.body.error.code).toBe('validation_error');
    expect(half.body.error.message).toBe('Há campos inválidos.');
    expect(half.body.error.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          message: 'Informe o tipo e a chave PIX, ou omita os dois.',
        }),
      ]),
    );
    expect(await readState(pool)).toEqual(guest.state);

    const extra = await postRegistration(app, guest.token, {
      fields: { extra: 'fora' },
    });
    expect(extra.status).toBe(400);
    expect(extra.body.error.code).toBe('validation_error');
    expect(extra.body.error.message).toBe('Há campos inválidos.');
    expect(extra.status).not.toBe(201);
    expect(await readState(pool)).toEqual(guest.state);
  });

  it('Cenário 33 — POST sem sessão', async () => {
    const guest = await prepareGuest(app, pool, passwordHash);
    const missing = await postRegistration(app, undefined);
    const invalid = await postRegistration(app, undefined, {
      authorization: 'Bearer invalido',
    });

    for (const response of [missing, invalid]) {
      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        error: {
          code: 'unauthenticated',
          message: 'Sessão ausente ou expirada.',
        },
      });
      expect(response.status).not.toBe(201);
    }
    expect(await readState(pool)).toEqual(guest.state);

    const registered = await prepareGuest(app, pool, passwordHash);
    const created = await postRegistration(app, registered.token);
    expect(created.status).toBe(201);
    const before = await readState(pool);

    const withoutSession = await postRegistration(app, undefined);
    expect(withoutSession.status).toBe(401);
    expect(withoutSession.body).toEqual({
      error: {
        code: 'unauthenticated',
        message: 'Sessão ausente ou expirada.',
      },
    });
    expect(withoutSession.status).not.toBe(409);
    expect(await readState(pool)).toEqual(before);
    expect(await registrationCount(pool, GUEST_EMAIL)).toBe(1);
  });

  it('Cenário 34 — Segundo POST do mesmo usuário não cria outra linha', async () => {
    const guest = await prepareGuest(app, pool, passwordHash);
    const created = await postRegistration(app, guest.token);
    expect(created.status).toBe(201);
    const before = await readState(pool);
    const usersBefore = await countUsers(pool);

    const again = await postRegistration(app, guest.token);
    const empty = await request(app.getHttpServer())
      .post('/v1/registrations')
      .set('Authorization', `Bearer ${guest.token}`)
      .send({});
    const invalid = await postRegistration(app, guest.token, {
      fields: { 'company.cnpj': '123' },
    });

    for (const response of [again, empty, invalid]) {
      expect(response.status).toBe(409);
      expect(response.status).not.toBe(400);
      expect(response.body).toEqual({
        error: {
          code: 'registration_exists',
          message: 'Este usuário já possui um cadastro.',
        },
      });
    }
    expect(await registrationCount(pool, GUEST_EMAIL)).toBe(1);
    expect(await readState(pool)).toEqual(before);
    expect(await countUsers(pool)).toBe(usersBefore);
  });

  it('Cenário 35 — POST com CNPJ ou CPF de outro cadastro', async () => {
    await expectIdentifierConflict(app, pool, passwordHash, {
      cnpj: EXAMPLE_CNPJ,
      cpf: OTHER_CPF,
      code: 'cnpj_conflict',
      message: 'Este CNPJ já está vinculado a outro cadastro.',
      names: ['company.cnpj'],
    });
    await expectIdentifierConflict(app, pool, passwordHash, {
      cnpj: OTHER_CNPJ,
      cpf: EXAMPLE_CPF,
      code: 'cpf_conflict',
      message: 'Este CPF já está vinculado a outro cadastro.',
      names: ['legal_representative.cpf'],
    });
    await expectIdentifierConflict(app, pool, passwordHash, {
      cnpj: EXAMPLE_CNPJ,
      cpf: EXAMPLE_CPF,
      code: 'identifier_conflict',
      message: 'CNPJ e CPF já estão vinculados a outro cadastro.',
      names: ['company.cnpj', 'legal_representative.cpf'],
    });
  });

  it('Cenário 36 — POST que não conclui a gravação', async () => {
    process.env[REGISTRATION_WRITER_PROCESS_ENV] = FAILING_REGISTRATION_WRITER;
    let failingApp: INestApplication<App> | undefined;
    try {
      failingApp = await createApp(passwordHasher);
      const guest = await prepareGuest(failingApp, pool, passwordHash);

      const response = await postRegistration(failingApp, guest.token);

      expect(response.status).toBe(500);
      expect(response.body).toEqual({
        error: {
          code: 'persist_failed',
          message: 'Não foi possível salvar o cadastro.',
        },
      });
      expect(await readState(pool)).toEqual(guest.state);
      expect(await registrationCount(pool, GUEST_EMAIL)).toBe(0);
      await expectNoPartialRows(pool);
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

async function prepareGuest(
  application: INestApplication<App>,
  pool: Pool,
  passwordHash: string,
): Promise<GuestSession> {
  await resetProof(pool);
  const userId = await insertGuest(pool, passwordHash);
  const token = await login(application);
  return { userId, token, state: await readState(pool) };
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

function postRegistration(
  application: INestApplication<App>,
  token: string | undefined,
  options: PostOptions = {},
) {
  const fields = { ...exampleFields(), ...options.fields };
  for (const name of options.omit ?? []) {
    delete fields[name];
  }
  const files = exampleFiles()
    .map((file) => {
      const replacement = options.files?.find(
        (item) => item.field === file.field,
      );
      return replacement ?? file;
    })
    .filter((file) => !options.omitFiles?.includes(file.field));
  const call = request(application.getHttpServer()).post('/v1/registrations');
  if (typeof options.authorization === 'string') {
    call.set('Authorization', options.authorization);
  } else if (options.authorization !== false && token !== undefined) {
    call.set('Authorization', `Bearer ${token}`);
  }
  for (const [name, value] of Object.entries(fields)) {
    call.field(name, value);
  }
  for (const file of files) {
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

function exampleFiles(): ExampleFile[] {
  return [
    {
      field: 'legal_representative.photo',
      filename: 'foto-3x4.jpg',
      mimeType: 'image/jpeg',
      content: Buffer.from('foto'),
    },
    ...DOCUMENT_FILES.map((document) => ({
      field: document.field,
      filename: document.filename,
      mimeType: document.mimeType,
      content: document.content,
    })),
  ];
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

async function insertOtherRegistration(
  pool: Pool,
  passwordHash: string,
  identifiers: { cnpj: string; cpf: string },
): Promise<void> {
  const user = await pool.query<{ id: string }>(
    `INSERT INTO users (email, password_hash)
     VALUES ($1, $2)
     RETURNING id`,
    [OTHER_EMAIL, passwordHash],
  );
  const recordedAt = '2026-02-01T12:00:00.000Z';
  const files = await pool.query<{ id: string; original_filename: string }>(
    `INSERT INTO files (
       storage_key,
       mime_type,
       size_bytes,
       original_filename,
       created_at,
       updated_at
     )
     VALUES
       ($1, 'image/jpeg', 4, 'foto-3x4.jpg', $6, $6),
       ($2, 'application/pdf', 4, 'cartao-cnpj.pdf', $6, $6),
       ($3, 'application/pdf', 8, 'comprovante-endereco.pdf', $6, $6),
       ($4, 'image/png', 2, 'identidade.png', $6, $6),
       ($5, 'image/jpeg', 5, 'comprovante-bancario.jpg', $6, $6)
     RETURNING id, original_filename`,
    [
      randomUUID(),
      randomUUID(),
      randomUUID(),
      randomUUID(),
      randomUUID(),
      recordedAt,
    ],
  );
  const fileId = (filename: string) => {
    const row = files.rows.find((item) => item.original_filename === filename);
    if (!row) {
      throw new Error(
        `Arquivo ausente no cadastro do outro usuário: ${filename}`,
      );
    }
    return row.id;
  };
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
     VALUES ($1, $2, 'Outra Empresa Ltda', NULL, '2020-01-01',
             'outra@exemplo.com', '11999999999', NULL, $3, $3)`,
    [registrationId, identifiers.cnpj, recordedAt],
  );
  await pool.query(
    `INSERT INTO company_addresses (
       registration_id, postal_code, street, neighborhood, city, uf,
       complement, created_at, updated_at
     )
     VALUES ($1, '01310100', 'Rua Outra', 'Centro', 'São Paulo', 'SP',
             NULL, $2, $2)`,
    [registrationId, recordedAt],
  );
  await pool.query(
    `INSERT INTO legal_representatives (
       registration_id, photo_file_id, full_name, cpf, rg, birth_date, role,
       created_at, updated_at
     )
     VALUES ($1, $2, 'Outra Pessoa', $3, 'RG 1', '1990-01-01', 'Sócia', $4, $4)`,
    [registrationId, fileId('foto-3x4.jpg'), identifiers.cpf, recordedAt],
  );
  await pool.query(
    `INSERT INTO bank_accounts (
       registration_id, bank_name, agency, account_number, account_type,
       pix_key_type, pix_key, created_at, updated_at
     )
     VALUES ($1, 'Banco Outro', '0001', '12345-6', 'checking', NULL, NULL, $2, $2)`,
    [registrationId, recordedAt],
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
      fileId('cartao-cnpj.pdf'),
      fileId('comprovante-endereco.pdf'),
      fileId('identidade.png'),
      fileId('comprovante-bancario.jpg'),
      recordedAt,
    ],
  );
}

async function expectIdentifierConflict(
  application: INestApplication<App>,
  pool: Pool,
  passwordHash: string,
  conflict: {
    cnpj: string;
    cpf: string;
    code: string;
    message: string;
    names: string[];
  },
): Promise<void> {
  const guest = await prepareGuest(application, pool, passwordHash);
  await insertOtherRegistration(pool, passwordHash, {
    cnpj: conflict.cnpj,
    cpf: conflict.cpf,
  });
  const before = await readState(pool);

  const response = await postRegistration(application, guest.token);

  expect(response.status).toBe(409);
  expect(response.body.error.code).toBe(conflict.code);
  expect(response.body.error.message).toBe(conflict.message);
  expect(response.body.error.fields).toEqual(
    expect.arrayContaining(
      conflict.names.map((name) => expect.objectContaining({ name })),
    ),
  );
  expect(await registrationCount(pool, GUEST_EMAIL)).toBe(0);
  expect(await readState(pool)).toEqual(before);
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

async function readRegistration(
  pool: Pool,
  userId: string,
): Promise<{
  id: string;
  user_id: string;
  truth_declared_at: string;
  created_at: string;
  updated_at: string;
}> {
  const result = await pool.query<{
    id: string;
    user_id: string;
    truth_declared_at: Date;
    created_at: Date;
    updated_at: Date;
  }>(
    `SELECT id, user_id, truth_declared_at, created_at, updated_at
     FROM registrations
     WHERE user_id = $1`,
    [userId],
  );
  const row = result.rows[0];
  return {
    id: row.id,
    user_id: row.user_id,
    truth_declared_at: row.truth_declared_at.toISOString(),
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

async function expectSavedRegistration(
  pool: Pool,
  userId: string,
): Promise<void> {
  const result = await pool.query<SavedCounts>(
    `SELECT
       (SELECT count(*)::int FROM registrations
        WHERE user_id = $1 AND truth_declared_at IS NOT NULL) AS registrations,
       (SELECT count(*)::int FROM company_profiles
        JOIN registrations ON registrations.id = company_profiles.registration_id
        WHERE registrations.user_id = $1) AS company_profiles,
       (SELECT count(*)::int FROM company_addresses
        JOIN registrations ON registrations.id = company_addresses.registration_id
        WHERE registrations.user_id = $1) AS company_addresses,
       (SELECT count(*)::int FROM legal_representatives
        JOIN registrations ON registrations.id = legal_representatives.registration_id
        WHERE registrations.user_id = $1) AS legal_representatives,
       (SELECT count(*)::int FROM bank_accounts
        JOIN registrations ON registrations.id = bank_accounts.registration_id
        WHERE registrations.user_id = $1) AS bank_accounts,
       (SELECT count(*)::int FROM registration_documents
        JOIN registrations ON registrations.id = registration_documents.registration_id
        WHERE registrations.user_id = $1) AS registration_documents,
       (SELECT count(*)::int FROM files) AS files,
       (SELECT count(*)::int FROM email_sends) AS email_sends,
       (SELECT count(*)::int FROM users) AS users`,
    [userId],
  );
  expect(result.rows[0]).toEqual({
    registrations: 1,
    company_profiles: 1,
    company_addresses: 1,
    legal_representatives: 1,
    bank_accounts: 1,
    registration_documents: 4,
    files: 5,
    email_sends: 0,
    users: 1,
  });
  const documents = await pool.query<{ document_type: string }>(
    `SELECT registration_documents.document_type
     FROM registration_documents
     JOIN registrations ON registrations.id = registration_documents.registration_id
     WHERE registrations.user_id = $1
     ORDER BY registration_documents.document_type`,
    [userId],
  );
  expect(documents.rows.map((row) => row.document_type).sort()).toEqual([
    'bank_proof',
    'cnpj_card',
    'company_address_proof',
    'legal_rep_id',
  ]);
}

async function expectNullPix(pool: Pool, userId: string): Promise<void> {
  const result = await pool.query<{
    pix_key_type: string | null;
    pix_key: string | null;
  }>(
    `SELECT pix_key_type::text AS pix_key_type, pix_key
     FROM bank_accounts
     JOIN registrations ON registrations.id = bank_accounts.registration_id
     WHERE registrations.user_id = $1`,
    [userId],
  );
  expect(result.rows).toEqual([{ pix_key_type: null, pix_key: null }]);
}

async function expectNoPartialRows(pool: Pool): Promise<void> {
  const result = await pool.query<SavedCounts>(
    `SELECT
       (SELECT count(*)::int FROM registrations) AS registrations,
       (SELECT count(*)::int FROM company_profiles) AS company_profiles,
       (SELECT count(*)::int FROM company_addresses) AS company_addresses,
       (SELECT count(*)::int FROM legal_representatives) AS legal_representatives,
       (SELECT count(*)::int FROM bank_accounts) AS bank_accounts,
       (SELECT count(*)::int FROM registration_documents) AS registration_documents,
       (SELECT count(*)::int FROM files) AS files,
       (SELECT count(*)::int FROM email_sends) AS email_sends,
       (SELECT count(*)::int FROM users) AS users`,
  );
  expect(result.rows[0]).toEqual({
    registrations: 0,
    company_profiles: 0,
    company_addresses: 0,
    legal_representatives: 0,
    bank_accounts: 0,
    registration_documents: 0,
    files: 0,
    email_sends: 0,
    users: 1,
  });
}

async function registrationCount(pool: Pool, email: string): Promise<number> {
  const result = await pool.query<{ count: number }>(
    `SELECT count(*)::int AS count
     FROM registrations
     JOIN users ON users.id = registrations.user_id
     WHERE users.email = $1`,
    [email],
  );
  return result.rows[0].count;
}

async function countUsers(pool: Pool): Promise<number> {
  const result = await pool.query<{ count: number }>(
    'SELECT count(*)::int AS count FROM users',
  );
  return result.rows[0].count;
}

function expectNullOptionals(body: {
  company: { trade_name: unknown; website: unknown };
  address: { complement: unknown };
  bank_account: { pix_key_type: unknown; pix_key: unknown };
}): void {
  expect(body.company.trade_name).toBeNull();
  expect(body.company.website).toBeNull();
  expect(body.address.complement).toBeNull();
  expect(body.bank_account.pix_key_type).toBeNull();
  expect(body.bank_account.pix_key).toBeNull();
}

function expectPublishedFile(
  file: {
    id: string;
    mime_type: string;
    original_filename: string;
    size_bytes: number;
    download_path: string;
    created_at: string;
  },
  expected: { mimeType: string; filename: string; sizeBytes: number },
): void {
  expect(file.id).toMatch(UUID);
  expect(file.mime_type).toBe(expected.mimeType);
  expect(file.original_filename).toBe(expected.filename);
  expect(file.size_bytes).toBe(expected.sizeBytes);
  expect(file.download_path).toBe(`/v1/files/${file.id}`);
  expect(file.created_at).toMatch(ISO_Z);
}

function expectValidation(
  response: {
    status: number;
    body: { error: { code: string; message: string; fields: FieldError[] } };
  },
  fields: FieldError[],
): void {
  expect(response.status).toBe(400);
  expect(response.body.error.code).toBe('validation_error');
  expect(response.body.error.message).toBe('Há campos inválidos.');
  if (fields.length > 0) {
    expect(response.body.error.fields).toEqual(expect.arrayContaining(fields));
  }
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
