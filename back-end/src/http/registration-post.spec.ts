import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { PoolClient } from 'pg';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../app.module.js';
import { FileStore, type SavedFile } from '../registration/file-store.js';
import {
  RegistrationRepository,
  type RegistrationDraft,
} from '../registration/registration.repository.js';
import type { UploadedPart } from '../registration/registration.schema.js';
import {
  FailingRegistrationWriter,
  RegistrationWriter,
} from '../registration/registration.writer.js';
import {
  clearIssuedSessions,
  rememberIssuedSession,
} from '../session/issued-session.js';

const REGISTRATION_ID = '8d2c1f40-6b1e-4a7c-9f30-1c2b3a4d5e6f';
const FILE_IDS = [
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222',
  '33333333-3333-4333-8333-333333333333',
  '44444444-4444-4444-8444-444444444444',
  '55555555-5555-4555-8555-555555555555',
];

type SqlCall = {
  sql: string;
  params: unknown[];
};

describe('POST /v1/registrations', () => {
  let app: INestApplication<App>;
  const hasRegistration = vi.fn<(userId: string) => Promise<boolean>>();
  const findTakenIdentifiers =
    vi.fn<
      (cnpj: string, cpf: string) => Promise<{ cnpj: boolean; cpf: boolean }>
    >();
  const calls: SqlCall[] = [];
  const registrations = new RegistrationRepository();
  const discard = vi.fn<(saved: readonly SavedFile[]) => Promise<void>>();
  const client = {
    query: vi.fn(async (sql: string, params: unknown[] = []) => {
      calls.push({ sql, params });
      if (sql.includes('INSERT INTO files')) {
        const recordedAt = params.at(-1);
        return {
          rows: FILE_IDS.map((id) => ({ id, created_at: recordedAt })),
        };
      }
      if (sql.includes('INSERT INTO registrations')) {
        const recordedAt = params[1];
        return {
          rows: [
            {
              id: REGISTRATION_ID,
              truth_declared_at: recordedAt,
              created_at: recordedAt,
              updated_at: recordedAt,
            },
          ],
        };
      }
      return { rows: [] };
    }),
  };

  beforeEach(async () => {
    clearIssuedSessions();
    calls.length = 0;
    hasRegistration.mockReset();
    findTakenIdentifiers.mockReset();
    discard.mockReset();
    client.query.mockClear();
    hasRegistration.mockResolvedValue(false);
    findTakenIdentifiers.mockResolvedValue({ cnpj: false, cpf: false });
    discard.mockResolvedValue(undefined);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(RegistrationRepository)
      .useValue({
        hasRegistration,
        findTakenIdentifiers,
        insertRegistration: (client: PoolClient, draft: RegistrationDraft) =>
          registrations.insertRegistration(client, draft),
        inTransaction: async (
          write: (connection: PoolClient) => Promise<unknown>,
        ) => {
          await client.query('BEGIN');
          try {
            const saved = await write(client as unknown as PoolClient);
            await client.query('COMMIT');
            return saved;
          } catch (error) {
            await client.query('ROLLBACK');
            throw error;
          }
        },
      })
      .overrideProvider(FileStore)
      .useValue({
        saveAll: async (parts: readonly UploadedPart[]) =>
          parts.map((part, index) => ({
            storageKey: `key-${index}`,
            mimeType: part.mimeType,
            originalFilename: part.filename,
            sizeBytes: part.content.length,
          })),
        discard,
      })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    clearIssuedSessions();
    await registrations.onModuleDestroy();
    await app.close();
  });

  it('cenário 25: grava o agregado de exemplo e devolve o Cadastro', async () => {
    const response = await postExample(app);

    expect(response.status).toBe(201);
    expect(response.body.id).toBe(REGISTRATION_ID);
    expect(response.body.created_at).toBe(response.body.updated_at);
    expect(response.body.created_at).toMatch(/Z$/);
    expect(response.body.truth_declared_at).toMatch(/Z$/);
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
        id: FILE_IDS[0],
        mime_type: 'image/jpeg',
        original_filename: 'foto-3x4.jpg',
        size_bytes: Buffer.from('foto').length,
        download_path: `/v1/files/${FILE_IDS[0]}`,
      },
    });
    expect(response.body.legal_representative.photo.created_at).toMatch(/Z$/);
    expect(response.body.bank_account).toEqual({
      bank_name: 'Banco do Brasil',
      agency: '1234-5',
      account_number: '123456-7',
      account_type: 'checking',
      pix_key_type: 'email',
      pix_key: 'contato@padariaexemplo.com.br',
    });
    expect(
      response.body.documents.map(
        (item: { document_type: string }) => item.document_type,
      ),
    ).toEqual([
      'cnpj_card',
      'company_address_proof',
      'legal_rep_id',
      'bank_proof',
    ]);
    expect(response.body.documents[0].file).toMatchObject({
      id: FILE_IDS[1],
      mime_type: 'application/pdf',
      original_filename: 'cartao-cnpj.pdf',
      download_path: `/v1/files/${FILE_IDS[1]}`,
    });
    expect(JSON.stringify(response.body)).not.toMatch(
      /storage_key|password_hash|company_profiles|company_addresses|legal_representatives|bank_accounts|registration_documents|"password"/,
    );
    expect(sqlText()).not.toMatch(/INSERT INTO users|INSERT INTO email_sends/);
    expect(sqlText()).toContain('COMMIT');
    expect(findTakenIdentifiers).toHaveBeenCalledWith(
      '11222333000181',
      '52998224725',
      undefined,
    );
    const recordedAt = calls.find((call) =>
      call.sql.includes('INSERT INTO registrations'),
    )?.params[1];
    expect(
      calls.find((call) => call.sql.includes('INSERT INTO registrations'))
        ?.params,
    ).toEqual(['user-1', recordedAt]);
    expect(
      calls.find((call) => call.sql.includes('INSERT INTO registrations'))?.sql,
    ).toContain('VALUES ($1, $2, $2, $2)');
    expect(
      calls.find((call) => call.sql.includes('INSERT INTO company_profiles'))
        ?.params,
    ).toEqual([
      REGISTRATION_ID,
      '11222333000181',
      'Padaria Exemplo Ltda',
      'Padaria Exemplo',
      '2014-05-12',
      'contato@padariaexemplo.com.br',
      '11987654321',
      'https://padariaexemplo.com.br',
      recordedAt,
    ]);
    expect(
      calls.find((call) => call.sql.includes('INSERT INTO company_addresses'))
        ?.params,
    ).toEqual([
      REGISTRATION_ID,
      '01310100',
      'Avenida Paulista',
      'Bela Vista',
      'São Paulo',
      'SP',
      'Sala 12',
      recordedAt,
    ]);
    expect(
      calls.find((call) =>
        call.sql.includes('INSERT INTO legal_representatives'),
      )?.params,
    ).toEqual([
      REGISTRATION_ID,
      FILE_IDS[0],
      'Maria Souza',
      '52998224725',
      '123456789 SSP/SP',
      '1986-09-03',
      'Sócia-administradora',
      recordedAt,
    ]);
    expect(
      calls.find((call) => call.sql.includes('INSERT INTO bank_accounts'))
        ?.params,
    ).toEqual([
      REGISTRATION_ID,
      'Banco do Brasil',
      '1234-5',
      '123456-7',
      'checking',
      'email',
      'contato@padariaexemplo.com.br',
      recordedAt,
    ]);
    expect(
      calls.find((call) =>
        call.sql.includes('INSERT INTO registration_documents'),
      )?.params,
    ).toEqual([
      REGISTRATION_ID,
      FILE_IDS[1],
      FILE_IDS[2],
      FILE_IDS[3],
      FILE_IDS[4],
      recordedAt,
    ]);
    expect(
      calls.find((call) => call.sql.includes('INSERT INTO files'))?.params,
    ).toEqual([
      'key-0',
      'image/jpeg',
      Buffer.from('foto').length,
      'foto-3x4.jpg',
      'key-1',
      'application/pdf',
      Buffer.from('cnpj').length,
      'cartao-cnpj.pdf',
      'key-2',
      'application/pdf',
      Buffer.from('endereco').length,
      'comprovante-endereco.pdf',
      'key-3',
      'image/png',
      Buffer.from('rg').length,
      'identidade.png',
      'key-4',
      'image/jpeg',
      Buffer.from('banco').length,
      'comprovante-bancario.jpg',
      recordedAt,
    ]);
  });

  it('cenário 26: opcionais ausentes ou vazios saem null', async () => {
    const omitted = await postExample(app, {
      omit: [
        'company.trade_name',
        'company.website',
        'address.complement',
        'bank_account.pix_key_type',
        'bank_account.pix_key',
      ],
    });
    const empty = await postExample(app, {
      fields: {
        'company.trade_name': '',
        'company.website': ' ',
        'address.complement': '',
        'bank_account.pix_key_type': '',
        'bank_account.pix_key': '  ',
      },
    });

    for (const response of [omitted, empty]) {
      expect(response.status).toBe(201);
      expect(response.body.company.trade_name).toBeNull();
      expect(response.body.company.website).toBeNull();
      expect(response.body.address.complement).toBeNull();
      expect(response.body.bank_account.pix_key_type).toBeNull();
      expect(response.body.bank_account.pix_key).toBeNull();
    }
  });

  it('cenário 27: normaliza espaços e UF, e recusa razão social só com espaços', async () => {
    const accepted = await postExample(app, {
      fields: {
        'company.legal_name': '  Padaria Exemplo Ltda  ',
        'address.uf': 'sp',
      },
    });
    const rejected = await postExample(app, {
      fields: { 'company.legal_name': '   ' },
    });

    expect(accepted.status).toBe(201);
    expect(accepted.body.company.legal_name).toBe('Padaria Exemplo Ltda');
    expect(accepted.body.address.uf).toBe('SP');
    expect(rejected.status).toBe(400);
    expect(rejected.body.error).toMatchObject({
      code: 'validation_error',
      message: 'Há campos inválidos.',
    });
    expect(rejected.body.error.fields).toEqual(
      expect.arrayContaining([
        { name: 'company.legal_name', message: 'Campo obrigatório.' },
      ]),
    );
  });

  it('cenário 28: aceita foto PDF de 10 MB', async () => {
    const content = Buffer.alloc(10_485_760, 2);
    const response = await postExample(app, {
      files: [
        {
          field: 'legal_representative.photo',
          filename: 'foto-3x4.pdf',
          mimeType: 'application/pdf',
          content,
        },
      ],
    });

    expect(response.status).toBe(201);
    expect(response.body.legal_representative.photo).toMatchObject({
      mime_type: 'application/pdf',
      original_filename: 'foto-3x4.pdf',
      size_bytes: 10_485_760,
    });
  });

  it('cenário 29: sem a declaração true não grava', async () => {
    for (const truth of [undefined, 'false', 'yes'] as const) {
      const response = await postExample(app, {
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
    expect(calls.some((call) => call.sql.startsWith('INSERT'))).toBe(false);
  });

  it('cenário 30: recusa campo inválido sem gravar', async () => {
    const both = await postExample(app, {
      fields: { 'company.cnpj': '', 'company.email': 'sem-arroba' },
    });
    expect(both.status).toBe(400);
    expect(both.body.error.fields).toEqual(
      expect.arrayContaining([
        { name: 'company.cnpj', message: 'Campo obrigatório.' },
        { name: 'company.email', message: 'E-mail inválido.' },
      ]),
    );

    const cases = [
      ['company.cnpj', '123', 'CNPJ inválido.'],
      ['legal_representative.cpf', '123', 'CPF inválido.'],
      ['address.postal_code', '123', 'CEP inválido.'],
      ['company.opening_date', '12-05-2014', 'Data inválida.'],
      ['address.uf', 'SPP', 'UF inválida.'],
      ['bank_account.account_type', 'corrente', 'Valor inválido.'],
    ] as const;
    for (const [name, value, message] of cases) {
      const response = await postExample(app, { fields: { [name]: value } });
      expect(response.status).toBe(400);
      expect(response.status).not.toBe(201);
      expect(response.body.error.code).toBe('validation_error');
      expect(response.body.error.fields).toEqual(
        expect.arrayContaining([{ name, message }]),
      );
    }
    expect(calls.some((call) => call.sql.startsWith('INSERT'))).toBe(false);
  });

  it('cenário 31: recusa arquivo ausente, tipo, vazio ou acima de 10 MB', async () => {
    const missingPhoto = await postExample(app, {
      omitFiles: ['legal_representative.photo'],
    });
    expect(missingPhoto.body.error.fields).toEqual(
      expect.arrayContaining([
        { name: 'legal_representative.photo', message: 'Arquivo obrigatório.' },
      ]),
    );

    const missingBank = await postExample(app, {
      omitFiles: ['documents.bank_proof'],
    });
    expect(missingBank.body.error.fields).toEqual(
      expect.arrayContaining([
        { name: 'documents.bank_proof', message: 'Arquivo obrigatório.' },
      ]),
    );

    const plain = await postExample(app, {
      files: [
        {
          field: 'documents.cnpj_card',
          filename: 'cartao-cnpj.pdf',
          mimeType: 'text/plain',
          content: Buffer.from('texto'),
        },
      ],
    });
    expect(plain.body.error.fields).toEqual(
      expect.arrayContaining([
        {
          name: 'documents.cnpj_card',
          message: 'O arquivo deve ser PDF, JPG ou PNG.',
        },
      ]),
    );

    const empty = await postExample(app, {
      files: [
        {
          field: 'documents.bank_proof',
          filename: 'comprovante-bancario.jpg',
          mimeType: 'image/jpeg',
          content: Buffer.alloc(0),
        },
      ],
    });
    expect(empty.body.error.fields).toEqual(
      expect.arrayContaining([
        { name: 'documents.bank_proof', message: 'Arquivo vazio.' },
      ]),
    );

    const huge = await postExample(app, {
      files: [
        {
          field: 'documents.legal_rep_id',
          filename: 'identidade.png',
          mimeType: 'image/png',
          content: Buffer.alloc(10_485_761, 1),
        },
      ],
    });
    expect(huge.status).toBe(400);
    expect(huge.body.error).toMatchObject({
      code: 'validation_error',
      message: 'Há campos inválidos.',
    });
    expect(huge.body.error.fields).toEqual(
      expect.arrayContaining([
        {
          name: 'documents.legal_rep_id',
          message: 'O arquivo excede 10 MB.',
        },
      ]),
    );
  });

  it('cenário 32: recusa PIX pela metade e parte desconhecida', async () => {
    const half = await postExample(app, { omit: ['bank_account.pix_key'] });
    const extra = await postExample(app, { fields: { extra: 'fora' } });

    expect(half.status).toBe(400);
    expect(half.body.error.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          message: 'Informe o tipo e a chave PIX, ou omita os dois.',
        }),
      ]),
    );
    expect(extra.status).toBe(400);
    expect(extra.body.error).toMatchObject({
      code: 'validation_error',
      message: 'Há campos inválidos.',
    });
    expect(extra.status).not.toBe(201);
    expect(calls.some((call) => call.sql.startsWith('INSERT'))).toBe(false);
  });

  it('cenário 33: sem sessão responde 401 antes do cadastro existente', async () => {
    const missing = await postExample(app, { authorization: false });
    const invalid = await postExample(app, {
      authorization: 'Bearer invalido',
    });
    hasRegistration.mockResolvedValue(true);
    const existing = await postExample(app, { authorization: false });

    for (const response of [missing, invalid, existing]) {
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
    expect(existing.status).not.toBe(409);
  });

  it('cenário 34: o segundo POST não valida o corpo', async () => {
    hasRegistration.mockResolvedValue(true);
    const again = await postExample(app);
    const empty = await request(app.getHttpServer())
      .post('/v1/registrations')
      .set('Authorization', bearer())
      .send({});
    const invalid = await postExample(app, {
      fields: { 'company.cnpj': '123' },
    });

    for (const response of [again, empty, invalid]) {
      expect(response.status).toBe(409);
      expect(response.body).toEqual({
        error: {
          code: 'registration_exists',
          message: 'Este usuário já possui um cadastro.',
        },
      });
      expect(response.body.error).not.toHaveProperty('fields');
    }
    expect(findTakenIdentifiers).not.toHaveBeenCalled();
    expect(calls.some((call) => call.sql.startsWith('INSERT'))).toBe(false);
  });

  it('cenário 35: conflito de CNPJ, CPF ou dos dois', async () => {
    findTakenIdentifiers.mockResolvedValue({ cnpj: true, cpf: false });
    const cnpj = await postExample(app);
    findTakenIdentifiers.mockResolvedValue({ cnpj: false, cpf: true });
    const cpf = await postExample(app);
    findTakenIdentifiers.mockResolvedValue({ cnpj: true, cpf: true });
    const both = await postExample(app);

    expect(cnpj.status).toBe(409);
    expect(cnpj.body.error.code).toBe('cnpj_conflict');
    expect(cnpj.body.error.message).toBe(
      'Este CNPJ já está vinculado a outro cadastro.',
    );
    expect(cnpj.body.error.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'company.cnpj' }),
      ]),
    );
    expect(cpf.body.error.code).toBe('cpf_conflict');
    expect(cpf.body.error.message).toBe(
      'Este CPF já está vinculado a outro cadastro.',
    );
    expect(cpf.body.error.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'legal_representative.cpf' }),
      ]),
    );
    expect(both.status).toBe(409);
    expect(both.body.error.code).toBe('identifier_conflict');
    expect(both.body.error.message).toBe(
      'CNPJ e CPF já estão vinculados a outro cadastro.',
    );
    expect(both.body.error.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'company.cnpj' }),
        expect.objectContaining({ name: 'legal_representative.cpf' }),
      ]),
    );
    expect(calls.some((call) => call.sql.startsWith('INSERT'))).toBe(false);
  });

  function sqlText(): string {
    return calls.map((call) => call.sql).join('\n');
  }
});

describe('POST /v1/registrations com escritor que falha', () => {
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
        hasRegistration: async () => false,
        findTakenIdentifiers: async () => ({ cnpj: false, cpf: false }),
        inTransaction: async (
          write: (connection: PoolClient) => Promise<unknown>,
        ) => {
          calls.push('BEGIN');
          try {
            const saved = await write({
              query: async (sql: string) => {
                calls.push(sql);
                return { rows: [] };
              },
            } as unknown as PoolClient);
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
        saveAll: async (parts: readonly UploadedPart[]) =>
          parts.map((part, index) => ({
            storageKey: `key-${index}`,
            mimeType: part.mimeType,
            originalFilename: part.filename,
            sizeBytes: part.content.length,
          })),
        discard,
      })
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

  it('cenário 36: falha antes do commit, desfaz e apaga os binários', async () => {
    const response = await postExample(app);

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      error: {
        code: 'persist_failed',
        message: 'Não foi possível salvar o cadastro.',
      },
    });
    expect(response.body.error).not.toHaveProperty('fields');
    expect(calls).toEqual(['BEGIN', 'ROLLBACK']);
    expect(discard).toHaveBeenCalledOnce();
  });
});

function bearer(): string {
  rememberIssuedSession('token-da-conta', 'user-1');
  return 'Bearer token-da-conta';
}

function postExample(
  app: INestApplication<App>,
  options: {
    authorization?: string | false;
    fields?: Record<string, string>;
    omit?: string[];
    files?: Array<{
      field: string;
      filename: string;
      mimeType: string;
      content: Buffer;
    }>;
    omitFiles?: string[];
  } = {},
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
  const call = request(app.getHttpServer()).post('/v1/registrations');
  if (options.authorization !== false) {
    call.set('Authorization', options.authorization ?? bearer());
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

function exampleFiles(): Array<{
  field: string;
  filename: string;
  mimeType: string;
  content: Buffer;
}> {
  return [
    {
      field: 'legal_representative.photo',
      filename: 'foto-3x4.jpg',
      mimeType: 'image/jpeg',
      content: Buffer.from('foto'),
    },
    {
      field: 'documents.cnpj_card',
      filename: 'cartao-cnpj.pdf',
      mimeType: 'application/pdf',
      content: Buffer.from('cnpj'),
    },
    {
      field: 'documents.company_address_proof',
      filename: 'comprovante-endereco.pdf',
      mimeType: 'application/pdf',
      content: Buffer.from('endereco'),
    },
    {
      field: 'documents.legal_rep_id',
      filename: 'identidade.png',
      mimeType: 'image/png',
      content: Buffer.from('rg'),
    },
    {
      field: 'documents.bank_proof',
      filename: 'comprovante-bancario.jpg',
      mimeType: 'image/jpeg',
      content: Buffer.from('banco'),
    },
  ];
}
