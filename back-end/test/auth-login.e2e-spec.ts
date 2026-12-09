import { INestApplication } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';

const DATABASE_URL =
  'postgres://confere:confere@localhost:5432/confere_login_prova';
const GUEST_EMAIL = 'convidado@exemplo.com';
const PASSWORD = 'senha-exemplo';
const ABSENT_EMAIL = 'ausente@exemplo.com';

const INVALID_CREDENTIALS_BODY = {
  error: {
    code: 'invalid_credentials',
    message: 'E-mail ou senha inválidos.',
  },
};

const REQUIRED_FIELDS = [
  { name: 'email', message: 'Campo obrigatório.' },
  { name: 'password', message: 'Campo obrigatório.' },
];

const FORBIDDEN_KEYS = ['password', 'password_hash', 'storage_key'];

type FieldError = {
  name: string;
  message: string;
};

type TableCounts = {
  users: number;
  registrations: number;
};

type UserSnapshot = {
  email: string;
  password_hash: string;
  updated_at: string;
};

type RegistrationSnapshot = {
  id: string;
  user_id: string;
  truth_declared_at: string;
  created_at: string;
  updated_at: string;
};

describe('POST /v1/auth/login (e2e)', () => {
  let app: INestApplication<App>;
  let pool: Pool;
  let passwordHash: string;

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    const passwordHasher = new PasswordHasher({ logN: 10 });
    passwordHash = await passwordHasher.hash(PASSWORD);

    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PasswordHasher)
      .useValue(passwordHasher)
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    pool = new Pool({ connectionString: DATABASE_URL });
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  beforeEach(async () => {
    await pool.query('TRUNCATE TABLE users RESTART IDENTITY CASCADE');
  });

  it('Cenário 1 — Login sem cadastro salvo', async () => {
    await insertGuestAccount(pool, passwordHash);
    expect(await tableCounts(pool)).toEqual({ users: 1, registrations: 0 });

    const first = await postLogin(app, {
      email: GUEST_EMAIL,
      password: PASSWORD,
    });
    expect(first.status).toBe(200);
    assertSuccessBody(first.body, false);

    const second = await postLogin(
      app,
      { email: GUEST_EMAIL, password: PASSWORD },
      'Bearer invalido',
    );
    expect(second.status).toBe(200);
    assertSuccessBody(second.body, false);

    expect(await tableCounts(pool)).toEqual({ users: 1, registrations: 0 });
  });

  it('Cenário 2 — Login com cadastro salvo', async () => {
    const userId = await insertGuestAccount(pool, passwordHash);
    await pool.query(
      `INSERT INTO registrations (user_id, truth_declared_at)
       VALUES ($1, TIMESTAMPTZ '2026-01-15T12:00:00.000Z')`,
      [userId],
    );
    const before = await readRegistration(pool, userId);
    expect(before.truth_declared_at).not.toBe('');

    const response = await postLogin(app, {
      email: GUEST_EMAIL,
      password: PASSWORD,
    });

    expect(response.status).toBe(200);
    assertSuccessBody(response.body, true);
    expect(await readRegistration(pool, userId)).toEqual(before);
    expect((await tableCounts(pool)).users).toBe(1);
  });

  it('Cenário 3 — Senha que não confere', async () => {
    await insertGuestAccount(pool, passwordHash);
    const before = await readGuestUser(pool);

    const response = await postLogin(app, {
      email: GUEST_EMAIL,
      password: 'outra-senha',
    });

    expect(response.status).toBe(401);
    assertInvalidCredentials(response.body);
    expect(await readGuestUser(pool)).toEqual(before);
  });

  it('Cenário 4 — Conta inexistente, mesma resposta', async () => {
    const before = await tableCounts(pool);
    expect(await emailExists(pool, ABSENT_EMAIL)).toBe(false);

    const response = await postLogin(app, {
      email: ABSENT_EMAIL,
      password: PASSWORD,
    });

    expect(response.status).toBe(401);
    assertInvalidCredentials(response.body);
    expect(await tableCounts(pool)).toEqual(before);
    expect(await emailExists(pool, ABSENT_EMAIL)).toBe(false);
  });

  it('Cenário 5 — E-mail e senha vazios ou ausentes', async () => {
    await insertGuestAccount(pool, passwordHash);

    const empty = await postLogin(app, { email: '', password: '' });
    const missing = await postLogin(app, {});

    expect(empty.status).toBe(400);
    expect(empty.status).not.toBe(401);
    expect(missing.status).toBe(empty.status);
    expect(missing.status).not.toBe(401);

    const emptyError = validationError(empty.body);
    const missingError = validationError(missing.body);
    expect(emptyError.code).toBe('validation_error');
    expect(emptyError.message).toBe('Há campos inválidos.');
    expect(missingError.code).toBe(emptyError.code);
    expect(missingError.message).toBe(emptyError.message);
    expect(sortFields(emptyError.fields)).toEqual(REQUIRED_FIELDS);
    expect(sortFields(missingError.fields)).toEqual(
      sortFields(emptyError.fields),
    );
  });

  it('Cenário 6 — E-mail sem formato válido', async () => {
    await insertGuestAccount(pool, passwordHash);

    const response = await postLogin(app, {
      email: 'sem-arroba',
      password: PASSWORD,
    });

    expect(response.status).toBe(400);
    expect(response.status).not.toBe(401);
    const error = validationError(response.body);
    expect(error.code).toBe('validation_error');
    expect(error.message).toBe('Há campos inválidos.');
    expect(error.fields).toEqual(
      expect.arrayContaining([
        { name: 'email', message: 'E-mail inválido.' },
      ]),
    );
    expect(response.body).not.toHaveProperty('token');
  });

  it('Cenário 7 — Senha vazia com e-mail preenchido', async () => {
    await insertGuestAccount(pool, passwordHash);

    const response = await postLogin(app, {
      email: GUEST_EMAIL,
      password: '',
    });

    expect(response.status).toBe(400);
    expect(response.status).not.toBe(401);
    const error = validationError(response.body);
    expect(error.code).toBe('validation_error');
    expect(error.fields).toEqual(
      expect.arrayContaining([
        { name: 'password', message: 'Campo obrigatório.' },
      ]),
    );
  });

  it('Cenário 8 — Campo que o contrato não lista', async () => {
    await insertGuestAccount(pool, passwordHash);
    const beforeCounts = await tableCounts(pool);
    const beforeHash = (await readGuestUser(pool)).password_hash;
    expect(beforeCounts).toEqual({ users: 1, registrations: 0 });

    const response = await postLogin(app, {
      email: GUEST_EMAIL,
      password: PASSWORD,
      extra: 'fora-do-contrato',
    });

    expect(response.status).toBe(400);
    const error = validationError(response.body);
    expect(error.code).toBe('validation_error');
    expect(error.message).toBe('Há campos inválidos.');
    expect(response.body).not.toHaveProperty('token');
    expect(await tableCounts(pool)).toEqual(beforeCounts);
    expect((await readGuestUser(pool)).password_hash).toBe(beforeHash);
  });
});

function postLogin(
  app: INestApplication<App>,
  body: Record<string, unknown>,
  authorization?: string,
) {
  const call = request(app.getHttpServer())
    .post('/v1/auth/login')
    .set('Content-Type', 'application/json');
  if (authorization !== undefined) {
    call.set('Authorization', authorization);
  }
  return call.send(body);
}

async function insertGuestAccount(
  pool: Pool,
  passwordHash: string,
): Promise<string> {
  const result = await pool.query<{ id: string }>(
    `INSERT INTO users (email, password_hash)
     VALUES ($1, $2)
     RETURNING id`,
    [GUEST_EMAIL, passwordHash],
  );
  return result.rows[0].id;
}

async function tableCounts(pool: Pool): Promise<TableCounts> {
  const result = await pool.query<TableCounts>(
    `SELECT
       (SELECT count(*)::int FROM users) AS users,
       (SELECT count(*)::int FROM registrations) AS registrations`,
  );
  return result.rows[0];
}

async function emailExists(pool: Pool, email: string): Promise<boolean> {
  const result = await pool.query<{ count: number }>(
    'SELECT count(*)::int AS count FROM users WHERE email = $1',
    [email],
  );
  return result.rows[0].count > 0;
}

async function readGuestUser(pool: Pool): Promise<UserSnapshot> {
  const result = await pool.query<{
    email: string;
    password_hash: string;
    updated_at: Date;
  }>(
    `SELECT email, password_hash, updated_at
     FROM users
     WHERE email = $1`,
    [GUEST_EMAIL],
  );
  const row = result.rows[0];
  return {
    email: row.email,
    password_hash: row.password_hash,
    updated_at: row.updated_at.toISOString(),
  };
}

async function readRegistration(
  pool: Pool,
  userId: string,
): Promise<RegistrationSnapshot> {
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

function assertSuccessBody(body: unknown, hasRegistration: boolean): void {
  const record = asRecord(body);
  expect(typeof record.token).toBe('string');
  expect(record.token).not.toBe('');
  expect(record.has_registration).toBe(hasRegistration);
  const serialized = JSON.stringify(body);
  for (const key of FORBIDDEN_KEYS) {
    expect(serialized).not.toContain(`"${key}"`);
    expect(collectKeys(body)).not.toContain(key);
  }
  expect(serialized).not.toContain(PASSWORD);
}

function assertInvalidCredentials(body: unknown): void {
  expect(body).toEqual(INVALID_CREDENTIALS_BODY);
  expect(JSON.stringify(body)).toBe(JSON.stringify(INVALID_CREDENTIALS_BODY));
  const record = asRecord(body);
  expect(record).not.toHaveProperty('token');
  expect(asRecord(record.error)).not.toHaveProperty('fields');
  expect(JSON.stringify(body)).not.toMatch(/não existe|inexistente|not found/i);
}

function validationError(body: unknown): {
  code: string;
  message: string;
  fields: FieldError[];
} {
  const error = asRecord(asRecord(body).error);
  expect(Array.isArray(error.fields)).toBe(true);
  return {
    code: String(error.code),
    message: String(error.message),
    fields: error.fields as FieldError[],
  };
}

function sortFields(fields: FieldError[]): FieldError[] {
  return [...fields].sort((left, right) => left.name.localeCompare(right.name));
}

function asRecord(value: unknown): Record<string, unknown> {
  expect(value).toEqual(expect.any(Object));
  expect(Array.isArray(value)).toBe(false);
  return value as Record<string, unknown>;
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
