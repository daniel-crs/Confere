import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { PoolClient } from 'pg';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../app.module.js';
import { FileStore, type SavedFile } from '../registration/file-store.js';
import { RegistrationRepository } from '../registration/registration.repository.js';
import {
  FailingRegistrationWriter,
  RegistrationWriter,
} from '../registration/registration.writer.js';
import {
  clearIssuedSessions,
  rememberIssuedSession,
} from '../session/issued-session.js';

const REGISTRATION_ID = '8d2c1f40-6b1e-4a7c-9f30-1c2b3a4d5e6f';
const OTHER_CNPJ = '33444555000181';
const OTHER_CPF = '39053344705';

const updatedView = {
  id: REGISTRATION_ID,
  created_at: '2026-11-20T12:00:00.000Z',
  updated_at: '2026-12-10T19:00:00.000Z',
  truth_declared_at: '2026-12-10T19:00:00.000Z',
  company: {
    cnpj: '11222333000181',
    legal_name: 'Padaria Exemplo Ltda',
  },
};

describe('PUT /v1/registrations/me', () => {
  let app: INestApplication<App>;
  const hasRegistration = vi.fn<(userId: string) => Promise<boolean>>();
  const findOwn = vi.fn<(userId: string) => Promise<unknown>>();
  const findTakenIdentifiers =
    vi.fn<
      (
        cnpj: string,
        cpf: string,
        excludeRegistrationId?: string,
      ) => Promise<{ cnpj: boolean; cpf: boolean }>
    >();
  const updateRegistration = vi.fn();
  const discard = vi.fn<(saved: readonly SavedFile[]) => Promise<void>>();
  const calls: string[] = [];

  beforeEach(async () => {
    clearIssuedSessions();
    calls.length = 0;
    hasRegistration.mockReset();
    findOwn.mockReset();
    findTakenIdentifiers.mockReset();
    updateRegistration.mockReset();
    discard.mockReset();
    hasRegistration.mockResolvedValue(true);
    findOwn.mockResolvedValue({ id: REGISTRATION_ID });
    findTakenIdentifiers.mockResolvedValue({ cnpj: false, cpf: false });
    updateRegistration.mockResolvedValue({
      view: updatedView,
      obsoleteFiles: [],
    });
    discard.mockResolvedValue(undefined);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(RegistrationRepository)
      .useValue({
        hasRegistration,
        findOwn,
        findTakenIdentifiers,
        updateRegistration,
        inTransaction: async (
          write: (connection: PoolClient) => Promise<unknown>,
        ) => {
          calls.push('BEGIN');
          try {
            const saved = await write({} as PoolClient);
            calls.push('COMMIT');
            return saved;
          } catch (error) {
            calls.push('ROLLBACK');
            throw error;
          }
        },
      })
      .overrideProvider(FileStore)
      .useValue({
        saveAll: vi.fn(),
        discard,
      })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    clearIssuedSessions();
    await app.close();
  });

  it('cenário 7: sem sessão responde 401 antes do cadastro', async () => {
    const missing = await putExample(app, { authorization: false });
    const invalid = await putExample(app, {
      authorization: 'Bearer invalido',
    });
    hasRegistration.mockResolvedValue(false);
    const absentRegistration = await putExample(app, {
      authorization: false,
    });

    for (const response of [missing, invalid, absentRegistration]) {
      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        error: {
          code: 'unauthenticated',
          message: 'Sessão ausente ou expirada.',
        },
      });
      expect(response.body.error).not.toHaveProperty('fields');
    }
    expect(hasRegistration).not.toHaveBeenCalled();
    expect(findOwn).not.toHaveBeenCalled();
    expect(updateRegistration).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
  });

  it('cenário 8: sem cadastro responde 404 antes do corpo', async () => {
    hasRegistration.mockResolvedValue(false);
    const valid = await putExample(app);
    const invalidName = await putExample(app, {
      fields: { 'company.legal_name': '' },
    });
    const invalidTruth = await putExample(app, { omit: ['truth_declared'] });
    const raw = await request(app.getHttpServer())
      .put('/v1/registrations/me')
      .set('Authorization', bearer())
      .send({});

    for (const response of [valid, invalidName, invalidTruth, raw]) {
      expect(response.status).toBe(404);
      expect(response.body).toEqual({
        error: {
          code: 'not_found',
          message: 'Cadastro não encontrado.',
        },
      });
      expect(response.body.error).not.toHaveProperty('fields');
    }
    expect(hasRegistration).toHaveBeenCalledWith('user-1');
    expect(findOwn).not.toHaveBeenCalled();
    expect(findTakenIdentifiers).not.toHaveBeenCalled();
    expect(updateRegistration).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
  });

  it('cenário 4: declaração ausente responde 400 e não substitui', async () => {
    for (const truth of [undefined, 'false', 'yes'] as const) {
      const response = await putExample(app, {
        fields: truth === undefined ? {} : { truth_declared: truth },
        omit: truth === undefined ? ['truth_declared'] : [],
      });
      expect(response.status).toBe(400);
      expect(response.body.error).toMatchObject({
        code: 'validation_error',
        message: 'Há campos inválidos.',
      });
      expect(response.body.error.fields).toEqual(
        expect.arrayContaining([
          {
            name: 'truth_declared',
            message: 'A declaração de veracidade é obrigatória.',
          },
        ]),
      );
    }
    expect(hasRegistration).toHaveBeenCalled();
    expect(findOwn).not.toHaveBeenCalled();
    expect(updateRegistration).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
  });

  it('cenário 9: razão social vazia responde 400 e não substitui', async () => {
    const response = await putExample(app, {
      fields: { 'company.legal_name': '' },
    });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({
      code: 'validation_error',
      message: 'Há campos inválidos.',
    });
    expect(response.body.error.fields).toEqual(
      expect.arrayContaining([
        { name: 'company.legal_name', message: 'Campo obrigatório.' },
      ]),
    );
    expect(updateRegistration).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
  });

  it('cenário 10: o próprio CNPJ e CPF substituem; o de outro conflita', async () => {
    const own = await putExample(app);
    findTakenIdentifiers.mockResolvedValue({ cnpj: true, cpf: false });
    const cnpj = await putExample(app, {
      fields: { 'company.cnpj': OTHER_CNPJ },
    });
    findTakenIdentifiers.mockResolvedValue({ cnpj: false, cpf: true });
    const cpf = await putExample(app, {
      fields: { 'legal_representative.cpf': OTHER_CPF },
    });

    expect(own.status).toBe(200);
    expect(own.body).toEqual(updatedView);
    expect(findTakenIdentifiers).toHaveBeenCalledWith(
      '11222333000181',
      '52998224725',
      REGISTRATION_ID,
    );
    expect(updateRegistration).toHaveBeenCalledTimes(1);
    expect(updateRegistration).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        userId: 'user-1',
        company: expect.objectContaining({ cnpj: '11222333000181' }),
        documents: {},
        legal_representative: expect.not.objectContaining({
          photo: expect.anything(),
        }),
      }),
    );
    expect(calls).toEqual(['BEGIN', 'COMMIT']);

    expect(cnpj.status).toBe(409);
    expect(cnpj.body).toEqual({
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
    expect(cpf.status).toBe(409);
    expect(cpf.body.error).toMatchObject({
      code: 'cpf_conflict',
      message: 'Este CPF já está vinculado a outro cadastro.',
      fields: [expect.objectContaining({ name: 'legal_representative.cpf' })],
    });
    expect(updateRegistration).toHaveBeenCalledTimes(1);
    expect(calls).toEqual(['BEGIN', 'COMMIT']);
  });
});

describe('PUT /v1/registrations/me com escritor que falha', () => {
  let app: INestApplication<App>;
  const discard = vi.fn<(saved: readonly SavedFile[]) => Promise<void>>();
  const calls: string[] = [];

  beforeEach(async () => {
    clearIssuedSessions();
    calls.length = 0;
    discard.mockReset();
    discard.mockResolvedValue(undefined);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(RegistrationRepository)
      .useValue({
        hasRegistration: async () => true,
        findOwn: async () => ({ id: REGISTRATION_ID }),
        findTakenIdentifiers: async () => ({ cnpj: false, cpf: false }),
        inTransaction: async (
          write: (connection: PoolClient) => Promise<unknown>,
        ) => {
          calls.push('BEGIN');
          try {
            const saved = await write({} as PoolClient);
            calls.push('COMMIT');
            return saved;
          } catch (error) {
            calls.push('ROLLBACK');
            throw error;
          }
        },
      })
      .overrideProvider(FileStore)
      .useValue({ saveAll: vi.fn(), discard })
      .overrideProvider(RegistrationWriter)
      .useValue(new FailingRegistrationWriter())
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    clearIssuedSessions();
    await app.close();
  });

  it('writer falho responde 500 e não confirma a substituição', async () => {
    const response = await putExample(app);

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      error: {
        code: 'persist_failed',
        message: 'Não foi possível salvar o cadastro.',
      },
    });
    expect(response.body.error).not.toHaveProperty('fields');
    expect(calls).toEqual(['BEGIN', 'ROLLBACK']);
    expect(discard).toHaveBeenCalledWith([]);
  });
});

function bearer(): string {
  rememberIssuedSession('token-da-conta', 'user-1');
  return 'Bearer token-da-conta';
}

function putExample(
  app: INestApplication<App>,
  options: {
    authorization?: string | false;
    fields?: Record<string, string>;
    omit?: string[];
  } = {},
) {
  const fields = { ...exampleFields(), ...options.fields };
  for (const name of options.omit ?? []) {
    delete fields[name];
  }
  const call = request(app.getHttpServer()).put('/v1/registrations/me');
  if (options.authorization !== false) {
    call.set('Authorization', options.authorization ?? bearer());
  }
  for (const [name, value] of Object.entries(fields)) {
    call.field(name, value);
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
