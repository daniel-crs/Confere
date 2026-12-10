import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  CnpjConflictException,
  CpfConflictException,
  IdentifierConflictException,
  PersistFailedException,
  ResourceNotFoundException,
} from '../http/contract-exception.filter.js';
import {
  FileStore,
  registrationBinaryDirectory,
  type SavedFile,
} from './file-store.js';
import { RegistrationRepository } from './registration.repository.js';
import type { RegistrationInput } from './registration.schema.js';
import { RegistrationService } from './registration.service.js';
import {
  FAILING_REGISTRATION_WRITER,
  FailingRegistrationWriter,
  REGISTRATION_WRITER_PROCESS_ENV,
  RegistrationWriter,
  registrationWriterFromProcess,
} from './registration.writer.js';

const query = vi.hoisted(() => vi.fn());
const end = vi.hoisted(() => vi.fn());
const connect = vi.hoisted(() => vi.fn());

vi.mock('pg', () => ({
  Pool: class MockPool {
    query = query;
    end = end;
    connect = connect;
  },
}));

describe('RegistrationRepository', () => {
  const repository = new RegistrationRepository();

  beforeEach(() => {
    query.mockReset();
    end.mockReset();
    connect.mockReset();
    end.mockResolvedValue(undefined);
  });

  afterEach(async () => {
    await repository.onModuleDestroy();
  });

  it('lê a ausência com SQL parametrizado e sem gravar', async () => {
    query.mockResolvedValue({ rows: [{ has_registration: false }] });

    await expect(repository.hasRegistration('user-1')).resolves.toBe(false);

    expect(query).toHaveBeenCalledWith(
      expect.stringMatching(
        /SELECT EXISTS \(\s*SELECT 1\s+FROM registrations\s+WHERE registrations\.user_id = \$1\s*\) AS has_registration/,
      ),
      ['user-1'],
    );
    const sql = query.mock.calls[0]?.[0] as string;
    expect(sql).not.toMatch(/INSERT|UPDATE|DELETE/i);
  });

  it('reconhece a linha existente', async () => {
    query.mockResolvedValue({ rows: [{ has_registration: true }] });

    await expect(repository.hasRegistration('user-1')).resolves.toBe(true);
  });

  it('fecha o pool ao destruir o módulo', async () => {
    query.mockResolvedValue({ rows: [{ has_registration: false }] });

    await repository.hasRegistration('user-1');
    await repository.onModuleDestroy();

    expect(end).toHaveBeenCalledOnce();
  });
});

describe('RegistrationService', () => {
  const hasRegistration = vi.fn<(userId: string) => Promise<boolean>>();
  const service = new RegistrationService(
    { hasRegistration } as unknown as RegistrationRepository,
    {} as FileStore,
    {} as RegistrationWriter,
  );

  beforeEach(() => {
    hasRegistration.mockReset();
  });

  it('responde cadastro ausente sem devolver o objeto', async () => {
    hasRegistration.mockResolvedValue(false);

    await expect(service.readOwn('user-1')).rejects.toEqual(
      new ResourceNotFoundException('Cadastro não encontrado.'),
    );
    expect(hasRegistration).toHaveBeenCalledWith('user-1');
  });

  it('não serializa o cadastro quando a linha existe', async () => {
    hasRegistration.mockResolvedValue(true);

    await expect(service.readOwn('user-1')).resolves.toBeUndefined();
  });
});

describe('gravação do cadastro', () => {
  const repository = new RegistrationRepository();

  beforeEach(() => {
    query.mockReset();
    connect.mockReset();
  });

  afterEach(async () => {
    await repository.onModuleDestroy();
  });

  it('consulta CNPJ e CPF de outro cadastro antes do insert', async () => {
    query.mockResolvedValue({ rows: [{ cnpj_taken: true, cpf_taken: false }] });

    await expect(
      repository.findTakenIdentifiers('11222333000181', '52998224725'),
    ).resolves.toEqual({ cnpj: true, cpf: false });
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('company_profiles.cnpj = $1'),
      ['11222333000181', '52998224725'],
    );
    expect(query.mock.calls[0]?.[0]).toContain(
      'legal_representatives.cpf = $2',
    );
  });

  it('desfaz a transação quando o escritor falha', async () => {
    const clientQuery = vi.fn(async (_sql: string) => ({
      rows: [] as never[],
    }));
    const release = vi.fn();
    connect.mockResolvedValue({ query: clientQuery, release });

    await expect(
      repository.inTransaction(async () => {
        throw new Error('A gravação do cadastro não concluiu.');
      }),
    ).rejects.toThrow('A gravação do cadastro não concluiu.');

    expect(clientQuery.mock.calls.map((call) => call[0])).toEqual([
      'BEGIN',
      'ROLLBACK',
    ]);
    expect(release).toHaveBeenCalledOnce();
  });

  it('conclui a transação no caminho normal', async () => {
    const clientQuery = vi.fn(async (_sql: string) => ({
      rows: [] as never[],
    }));
    const release = vi.fn();
    connect.mockResolvedValue({ query: clientQuery, release });

    await expect(repository.inTransaction(async () => 'ok')).resolves.toBe(
      'ok',
    );

    expect(clientQuery.mock.calls.map((call) => call[0])).toEqual([
      'BEGIN',
      'COMMIT',
    ]);
    expect(release).toHaveBeenCalledOnce();
  });

  it('escolhe o escritor que falha só pela variável de processo', () => {
    const previous = process.env[REGISTRATION_WRITER_PROCESS_ENV];
    process.env[REGISTRATION_WRITER_PROCESS_ENV] = FAILING_REGISTRATION_WRITER;
    try {
      expect(registrationWriterFromProcess(repository)).toBeInstanceOf(
        FailingRegistrationWriter,
      );
    } finally {
      if (previous === undefined) {
        delete process.env[REGISTRATION_WRITER_PROCESS_ENV];
      } else {
        process.env[REGISTRATION_WRITER_PROCESS_ENV] = previous;
      }
    }
    expect(registrationWriterFromProcess(repository)).not.toBeInstanceOf(
      FailingRegistrationWriter,
    );
  });
});

describe('FileStore', () => {
  const store = new FileStore();

  it('grava o binário fora do banco e apaga a tentativa', async () => {
    const saved = await store.saveAll([
      {
        filename: 'foto-3x4.jpg',
        mimeType: 'image/jpeg',
        content: Buffer.from('foto'),
      },
    ]);
    const stored = saved[0];
    expect(stored?.storageKey).not.toMatch(/[\\/]/);
    const absolute = path.join(
      registrationBinaryDirectory(),
      stored?.storageKey ?? '',
    );
    await expect(readFile(absolute)).resolves.toEqual(Buffer.from('foto'));

    await store.discard(saved);

    await expect(readFile(absolute)).rejects.toMatchObject({ code: 'ENOENT' });
  });
});

describe('RegistrationService.create', () => {
  const findTakenIdentifiers =
    vi.fn<
      (cnpj: string, cpf: string) => Promise<{ cnpj: boolean; cpf: boolean }>
    >();
  const inTransaction = vi.fn();
  const saveAll = vi.fn<(parts: unknown[]) => Promise<SavedFile[]>>();
  const discard = vi.fn<(saved: readonly SavedFile[]) => Promise<void>>();
  const write = vi.fn();
  const service = new RegistrationService(
    {
      findTakenIdentifiers,
      inTransaction,
    } as unknown as RegistrationRepository,
    { saveAll, discard } as unknown as FileStore,
    { write } as unknown as RegistrationWriter,
  );

  beforeEach(() => {
    findTakenIdentifiers.mockReset();
    inTransaction.mockReset();
    saveAll.mockReset();
    discard.mockReset();
    write.mockReset();
    discard.mockResolvedValue(undefined);
    saveAll.mockResolvedValue([
      saved('photo'),
      saved('cnpj'),
      saved('address'),
      saved('identity'),
      saved('bank'),
    ]);
    inTransaction.mockImplementation(
      async (callback: (client: object) => unknown) => callback({}),
    );
  });

  it('não grava quando CNPJ e CPF já estão em outro cadastro', async () => {
    findTakenIdentifiers.mockResolvedValue({ cnpj: true, cpf: true });

    await expect(service.create('user-1', registrationInput())).rejects.toEqual(
      new IdentifierConflictException(),
    );
    expect(saveAll).not.toHaveBeenCalled();
  });

  it('separa conflito só de CNPJ e só de CPF', async () => {
    findTakenIdentifiers.mockResolvedValue({ cnpj: true, cpf: false });
    await expect(service.create('user-1', registrationInput())).rejects.toEqual(
      new CnpjConflictException(),
    );

    findTakenIdentifiers.mockResolvedValue({ cnpj: false, cpf: true });
    await expect(service.create('user-1', registrationInput())).rejects.toEqual(
      new CpfConflictException(),
    );
    expect(saveAll).not.toHaveBeenCalled();
  });

  it('apaga os binários e não vira persist_failed no UNIQUE de CNPJ', async () => {
    findTakenIdentifiers.mockResolvedValue({ cnpj: false, cpf: false });
    inTransaction.mockRejectedValue(
      Object.assign(new Error('duplicate'), {
        code: '23505',
        constraint: 'company_profiles_cnpj_key',
      }),
    );

    await expect(service.create('user-1', registrationInput())).rejects.toEqual(
      new CnpjConflictException(),
    );
    expect(discard).toHaveBeenCalledOnce();
  });

  it('responde persist_failed e apaga os binários quando o escritor falha', async () => {
    findTakenIdentifiers.mockResolvedValue({ cnpj: false, cpf: false });
    inTransaction.mockImplementation(async () => {
      throw new Error('A gravação do cadastro não concluiu.');
    });

    await expect(service.create('user-1', registrationInput())).rejects.toEqual(
      new PersistFailedException(),
    );
    expect(discard).toHaveBeenCalledOnce();
  });
});

function saved(storageKey: string): SavedFile {
  return {
    storageKey,
    mimeType: 'image/jpeg',
    originalFilename: `${storageKey}.jpg`,
    sizeBytes: 4,
  };
}

function registrationInput(): RegistrationInput {
  const file = {
    filename: 'arquivo.pdf',
    mimeType: 'application/pdf',
    content: Buffer.from('pdf'),
  };
  return {
    company: {
      cnpj: '11222333000181',
      legal_name: 'Padaria Exemplo Ltda',
      trade_name: 'Padaria Exemplo',
      opening_date: '2014-05-12',
      email: 'contato@padariaexemplo.com.br',
      phone: '11987654321',
      website: 'https://padariaexemplo.com.br',
    },
    address: {
      postal_code: '01310100',
      street: 'Avenida Paulista',
      neighborhood: 'Bela Vista',
      city: 'São Paulo',
      uf: 'SP',
      complement: 'Sala 12',
    },
    legal_representative: {
      full_name: 'Maria Souza',
      cpf: '52998224725',
      rg: '123456789 SSP/SP',
      birth_date: '1986-09-03',
      role: 'Sócia-administradora',
      photo: file,
    },
    bank_account: {
      bank_name: 'Banco do Brasil',
      agency: '1234-5',
      account_number: '123456-7',
      account_type: 'checking',
      pix_key_type: 'email',
      pix_key: 'contato@padariaexemplo.com.br',
    },
    documents: {
      cnpj_card: file,
      company_address_proof: file,
      legal_rep_id: file,
      bank_proof: file,
    },
  };
}
