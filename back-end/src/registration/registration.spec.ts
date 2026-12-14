import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  CnpjConflictException,
  CpfConflictException,
  EmailSendFailedException,
  IdentifierConflictException,
  PersistFailedException,
  ResourceNotFoundException,
} from '../http/contract-exception.filter.js';
import {
  FileStore,
  registrationBinaryDirectory,
  type SavedFile,
} from './file-store.js';
import { RegistrationEmailSender } from './registration.email-sender.js';
import { RegistrationRepository } from './registration.repository.js';
import type {
  RegistrationInput,
  RegistrationUpdateInput,
} from './registration.schema.js';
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

  it('lê o agregado sem ids de filhos, storage_key nem escrita', async () => {
    query
      .mockResolvedValueOnce({
        rows: [
          {
            id: '8d2c1f40-6b1e-4a7c-9f30-1c2b3a4d5e6f',
            truth_declared_at: new Date('2026-12-02T17:40:00.000Z'),
            created_at: new Date('2026-11-20T13:00:00.000Z'),
            updated_at: new Date('2026-12-02T17:40:00.000Z'),
            last_sent_at: null,
            cnpj: '11222333000181',
            legal_name: 'Padaria Exemplo Ltda',
            trade_name: 'Padaria Exemplo',
            opening_date: '2014-05-12',
            company_email: 'contato@padariaexemplo.com.br',
            phone: '11987654321',
            website: 'https://padariaexemplo.com.br',
            postal_code: '01310100',
            street: 'Avenida Paulista',
            neighborhood: 'Bela Vista',
            city: 'São Paulo',
            uf: 'SP',
            complement: 'Sala 12',
            full_name: 'Maria Souza',
            cpf: '52998224725',
            rg: '123456789 SSP/SP',
            birth_date: '1986-09-03',
            role: 'Sócia-administradora',
            photo_id: '11111111-2222-4333-8444-555555555551',
            photo_mime_type: 'image/jpeg',
            photo_size_bytes: '245760',
            photo_original_filename: 'foto-3x4.jpg',
            photo_created_at: new Date('2026-11-20T13:00:00.000Z'),
            bank_name: 'Banco do Brasil',
            agency: '1234-5',
            account_number: '123456-7',
            account_type: 'checking',
            pix_key_type: 'email',
            pix_key: 'contato@padariaexemplo.com.br',
          },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          {
            document_type: 'cnpj_card',
            file_id: '11111111-2222-4333-8444-555555555552',
            mime_type: 'application/pdf',
            size_bytes: '184320',
            original_filename: 'cartao-cnpj.pdf',
            created_at: new Date('2026-11-20T13:00:00.000Z'),
          },
          {
            document_type: 'company_address_proof',
            file_id: '11111111-2222-4333-8444-555555555553',
            mime_type: 'application/pdf',
            size_bytes: '204800',
            original_filename: 'comprovante-endereco.pdf',
            created_at: new Date('2026-11-20T13:00:00.000Z'),
          },
          {
            document_type: 'legal_rep_id',
            file_id: '11111111-2222-4333-8444-555555555554',
            mime_type: 'image/png',
            size_bytes: '512000',
            original_filename: 'identidade.png',
            created_at: new Date('2026-11-20T13:00:00.000Z'),
          },
          {
            document_type: 'bank_proof',
            file_id: '11111111-2222-4333-8444-555555555555',
            mime_type: 'image/jpeg',
            size_bytes: '307200',
            original_filename: 'comprovante-bancario.jpg',
            created_at: new Date('2026-11-20T13:00:00.000Z'),
          },
        ],
      });

    const view = await repository.findOwn('user-1');

    expect(view).toMatchObject({
      id: '8d2c1f40-6b1e-4a7c-9f30-1c2b3a4d5e6f',
      truth_declared_at: '2026-12-02T17:40:00.000Z',
      email_send_status: { state: 'not_sent', last_sent_at: null },
      company: { legal_name: 'Padaria Exemplo Ltda', cnpj: '11222333000181' },
      legal_representative: {
        full_name: 'Maria Souza',
        photo: {
          id: '11111111-2222-4333-8444-555555555551',
          download_path: '/v1/files/11111111-2222-4333-8444-555555555551',
          size_bytes: 245760,
        },
      },
      documents: [
        { document_type: 'cnpj_card' },
        { document_type: 'company_address_proof' },
        { document_type: 'legal_rep_id' },
        { document_type: 'bank_proof' },
      ],
    });
    expect(JSON.stringify(view)).not.toMatch(
      /storage_key|password_hash|"password"/,
    );
    expect(query.mock.calls[0]?.[0] as string).not.toMatch(
      /\b(INSERT|UPDATE|DELETE)\b/i,
    );
    expect(query.mock.calls[0]?.[0] as string).not.toMatch(/storage_key/);
    expect(query.mock.calls[1]?.[0] as string).toMatch(
      /WHEN 'cnpj_card' THEN 1/,
    );
  });

  it('deriva email_send_status sent a partir do maior sent_at', async () => {
    query
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'reg-1',
            truth_declared_at: new Date('2026-12-02T17:40:00.000Z'),
            created_at: new Date('2026-11-20T13:00:00.000Z'),
            updated_at: new Date('2026-12-02T17:40:00.000Z'),
            last_sent_at: new Date('2026-11-21T15:30:00.000Z'),
            cnpj: '11222333000181',
            legal_name: 'Padaria Exemplo Ltda',
            trade_name: null,
            opening_date: '2014-05-12',
            company_email: 'contato@padariaexemplo.com.br',
            phone: '11987654321',
            website: null,
            postal_code: '01310100',
            street: 'Avenida Paulista',
            neighborhood: 'Bela Vista',
            city: 'São Paulo',
            uf: 'SP',
            complement: null,
            full_name: 'Maria Souza',
            cpf: '52998224725',
            rg: '123456789 SSP/SP',
            birth_date: '1986-09-03',
            role: 'Sócia-administradora',
            photo_id: '11111111-2222-4333-8444-555555555551',
            photo_mime_type: 'image/jpeg',
            photo_size_bytes: 245760,
            photo_original_filename: 'foto-3x4.jpg',
            photo_created_at: new Date('2026-11-20T13:00:00.000Z'),
            bank_name: 'Banco do Brasil',
            agency: '1234-5',
            account_number: '123456-7',
            account_type: 'checking',
            pix_key_type: null,
            pix_key: null,
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] });

    await expect(repository.findOwn('user-1')).resolves.toMatchObject({
      email_send_status: {
        state: 'sent',
        last_sent_at: '2026-11-21T15:30:00.000Z',
      },
    });
  });

  it('devolve null quando não há cadastro', async () => {
    query.mockResolvedValueOnce({ rows: [] });

    await expect(repository.findOwn('user-1')).resolves.toBeNull();
    expect(query).toHaveBeenCalledOnce();
  });

  it('lista email_sends por sent_at decrescente sem gravar', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ id: 'reg-1' }] })
      .mockResolvedValueOnce({
        rows: [
          {
            id: '22222222-3333-4444-8555-666666666662',
            sent_at: new Date('2026-11-21T15:30:00.000Z'),
            recipient: 'equipe@zello.example',
          },
          {
            id: '22222222-3333-4444-8555-666666666661',
            sent_at: new Date('2026-11-20T10:00:00.000Z'),
            recipient: 'equipe@zello.example',
          },
        ],
      });

    await expect(repository.findOwnEmailSends('user-1')).resolves.toEqual({
      email_sends: [
        {
          id: '22222222-3333-4444-8555-666666666662',
          sent_at: '2026-11-21T15:30:00.000Z',
          recipient: 'equipe@zello.example',
        },
        {
          id: '22222222-3333-4444-8555-666666666661',
          sent_at: '2026-11-20T10:00:00.000Z',
          recipient: 'equipe@zello.example',
        },
      ],
    });
    expect(query.mock.calls[0]).toEqual([
      expect.stringMatching(
        /SELECT registrations\.id\s+FROM registrations\s+WHERE registrations\.user_id = \$1/,
      ),
      ['user-1'],
    ]);
    expect(query.mock.calls[1]?.[0] as string).toMatch(
      /ORDER BY email_sends\.sent_at DESC/,
    );
    expect(query.mock.calls[1]?.[0] as string).not.toMatch(
      /\b(INSERT|UPDATE|DELETE)\b/i,
    );
    expect(query.mock.calls[1]?.[1]).toEqual(['reg-1']);
  });

  it('devolve lista vazia quando há cadastro sem envios', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ id: 'reg-1' }] })
      .mockResolvedValueOnce({ rows: [] });

    await expect(repository.findOwnEmailSends('user-1')).resolves.toEqual({
      email_sends: [],
    });
  });

  it('devolve null no histórico quando não há cadastro', async () => {
    query.mockResolvedValueOnce({ rows: [] });

    await expect(repository.findOwnEmailSends('user-1')).resolves.toBeNull();
    expect(query).toHaveBeenCalledOnce();
  });

  it('insere email_send com created_at igual a sent_at e devolve ISO-8601', async () => {
    const sentAt = new Date('2026-12-11T18:40:00.000Z');
    query.mockResolvedValue({
      rows: [
        {
          id: '22222222-3333-4444-8555-666666666663',
          sent_at: sentAt,
          recipient: 'zello@exemplo.com',
        },
      ],
    });

    await expect(
      repository.insertEmailSend('reg-1', sentAt, 'zello@exemplo.com'),
    ).resolves.toEqual({
      id: '22222222-3333-4444-8555-666666666663',
      sent_at: '2026-12-11T18:40:00.000Z',
      recipient: 'zello@exemplo.com',
    });

    const sql = query.mock.calls[0]?.[0] as string;
    expect(sql).toMatch(/INSERT INTO email_sends\b/);
    expect(sql).toMatch(/gen_random_uuid\(\)/);
    expect(sql).toMatch(/\$2,\s*\$3,\s*\$2/);
    expect(sql).toMatch(
      /RETURNING[\s\S]*\bid\b[\s\S]*\bsent_at\b[\s\S]*\brecipient\b/,
    );
    expect(sql).not.toMatch(
      /\b(UPDATE|DELETE)\b|INSERT INTO (?!email_sends\b)\w+/i,
    );
    expect(query.mock.calls[0]?.[1]).toEqual([
      'reg-1',
      sentAt,
      'zello@exemplo.com',
    ]);
    expect(query).toHaveBeenCalledOnce();
  });

  it('lê metadados do arquivo do dono com checagem de vínculo', async () => {
    query.mockResolvedValue({
      rows: [
        {
          id: '11111111-2222-4333-8444-555555555552',
          storage_key: 'chave-no-disco',
          mime_type: 'application/pdf',
          size_bytes: '184320',
          original_filename: 'cartao-cnpj.pdf',
        },
      ],
    });

    await expect(
      repository.findOwnFile(
        'user-1',
        '11111111-2222-4333-8444-555555555552',
      ),
    ).resolves.toEqual({
      id: '11111111-2222-4333-8444-555555555552',
      storageKey: 'chave-no-disco',
      mimeType: 'application/pdf',
      originalFilename: 'cartao-cnpj.pdf',
      sizeBytes: 184320,
    });
    expect(query).toHaveBeenCalledWith(
      expect.stringMatching(
        /photo_file_id = files\.id[\s\S]*file_id = files\.id[\s\S]*user_id = \$2/,
      ),
      ['11111111-2222-4333-8444-555555555552', 'user-1'],
    );
    expect(query.mock.calls[0]?.[0] as string).not.toMatch(
      /\b(INSERT|UPDATE|DELETE)\b/i,
    );
  });

  it('devolve null para arquivo alheio ou inexistente', async () => {
    query.mockResolvedValue({ rows: [] });

    await expect(
      repository.findOwnFile(
        'user-1',
        'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
      ),
    ).resolves.toBeNull();
  });

  it('fecha o pool ao destruir o módulo', async () => {
    query.mockResolvedValue({ rows: [{ has_registration: false }] });

    await repository.hasRegistration('user-1');
    await repository.onModuleDestroy();

    expect(end).toHaveBeenCalledOnce();
  });
});

describe('RegistrationService', () => {
  const findOwn = vi.fn<(userId: string) => Promise<unknown>>();
  const findOwnEmailSends = vi.fn<(userId: string) => Promise<unknown>>();
  const findOwnFile =
    vi.fn<(userId: string, fileId: string) => Promise<unknown>>();
  const insertEmailSend =
    vi.fn<
      (
        registrationId: string,
        sentAt: Date,
        recipient: string,
      ) => Promise<unknown>
    >();
  const read = vi.fn<(storageKey: string) => Promise<Buffer>>();
  const send =
    vi.fn<(registration: unknown, attachments: unknown) => Promise<string>>();
  const service = new RegistrationService(
    {
      findOwn,
      findOwnEmailSends,
      findOwnFile,
      insertEmailSend,
    } as unknown as RegistrationRepository,
    { read } as unknown as FileStore,
    {} as RegistrationWriter,
    { send } as unknown as RegistrationEmailSender,
  );

  beforeEach(() => {
    findOwn.mockReset();
    findOwnEmailSends.mockReset();
    findOwnFile.mockReset();
    insertEmailSend.mockReset();
    read.mockReset();
    send.mockReset();
  });

  function stubOwnedFilesForSend(): void {
    findOwnFile.mockImplementation(async (_userId, fileId) => ({
      id: fileId,
      storageKey: `storage/${fileId}`,
      mimeType: 'application/octet-stream',
      originalFilename: `${fileId}.bin`,
      sizeBytes: 4,
    }));
    read.mockImplementation(async (storageKey) =>
      Buffer.from(storageKey, 'utf8'),
    );
  }

  function registrationForSend(overrides: Record<string, unknown> = {}) {
    return {
      id: 'reg-1',
      legal_representative: {
        photo: { id: 'file-photo' },
      },
      documents: [
        { document_type: 'cnpj_card', file: { id: 'file-cnpj' } },
        {
          document_type: 'company_address_proof',
          file: { id: 'file-address' },
        },
        { document_type: 'legal_rep_id', file: { id: 'file-id' } },
        { document_type: 'bank_proof', file: { id: 'file-bank' } },
      ],
      ...overrides,
    };
  }

  it('responde cadastro ausente sem devolver o objeto', async () => {
    findOwn.mockResolvedValue(null);

    await expect(service.readOwn('user-1')).rejects.toEqual(
      new ResourceNotFoundException('Cadastro não encontrado.'),
    );
    expect(findOwn).toHaveBeenCalledWith('user-1');
  });

  it('serializa o cadastro quando a linha existe', async () => {
    const view = {
      id: 'reg-1',
      email_send_status: { state: 'not_sent', last_sent_at: null },
    };
    findOwn.mockResolvedValue(view);

    await expect(service.readOwn('user-1')).resolves.toBe(view);
  });

  it('cenário 11: histórico sem cadastro responde 404', async () => {
    findOwnEmailSends.mockResolvedValue(null);

    await expect(service.listOwnEmailSends('user-1')).rejects.toEqual(
      new ResourceNotFoundException('Cadastro não encontrado.'),
    );
    expect(findOwnEmailSends).toHaveBeenCalledWith('user-1');
  });

  it('cenário 4: devolve o histórico ordenado do cadastro', async () => {
    const view = {
      email_sends: [
        {
          id: '22222222-3333-4444-8555-666666666662',
          sent_at: '2026-11-21T15:30:00.000Z',
          recipient: 'equipe@zello.example',
        },
        {
          id: '22222222-3333-4444-8555-666666666661',
          sent_at: '2026-11-20T10:00:00.000Z',
          recipient: 'equipe@zello.example',
        },
      ],
    };
    findOwnEmailSends.mockResolvedValue(view);

    await expect(service.listOwnEmailSends('user-1')).resolves.toBe(view);
  });

  it('responde 404 sem cadastro e não envia nem insere', async () => {
    findOwn.mockResolvedValue(null);

    await expect(service.sendOwn('user-1')).rejects.toEqual(
      new ResourceNotFoundException('Cadastro não encontrado.'),
    );
    expect(findOwn).toHaveBeenCalledWith('user-1');
    expect(send).not.toHaveBeenCalled();
    expect(insertEmailSend).not.toHaveBeenCalled();
  });

  it('não insere quando o sender não conclui', async () => {
    const view = registrationForSend();
    findOwn.mockResolvedValue(view);
    stubOwnedFilesForSend();
    send.mockRejectedValue(new Error('O envio do cadastro não concluiu.'));

    await expect(service.sendOwn('user-1')).rejects.toEqual(
      new EmailSendFailedException(),
    );
    expect(send).toHaveBeenCalledWith(view, expect.any(Array));
    expect(insertEmailSend).not.toHaveBeenCalled();
  });

  it('insere só depois do sender resolver e devolve a linha', async () => {
    const view = registrationForSend({
      company: { legal_name: 'Padaria Exemplo Ltda' },
    });
    const recorded = {
      id: '22222222-3333-4444-8555-666666666663',
      sent_at: '2026-12-11T18:40:00.000Z',
      recipient: 'zello@exemplo.com',
    };
    findOwn.mockResolvedValue(view);
    stubOwnedFilesForSend();
    send.mockResolvedValue('zello@exemplo.com');
    insertEmailSend.mockResolvedValue(recorded);
    const before = Date.now();

    await expect(service.sendOwn('user-1')).resolves.toBe(recorded);

    const after = Date.now();
    expect(send).toHaveBeenCalledWith(
      view,
      [
        {
          filename: 'file-photo.bin',
          contentType: 'application/octet-stream',
          content: Buffer.from('storage/file-photo', 'utf8'),
        },
        {
          filename: 'file-cnpj.bin',
          contentType: 'application/octet-stream',
          content: Buffer.from('storage/file-cnpj', 'utf8'),
        },
        {
          filename: 'file-address.bin',
          contentType: 'application/octet-stream',
          content: Buffer.from('storage/file-address', 'utf8'),
        },
        {
          filename: 'file-id.bin',
          contentType: 'application/octet-stream',
          content: Buffer.from('storage/file-id', 'utf8'),
        },
        {
          filename: 'file-bank.bin',
          contentType: 'application/octet-stream',
          content: Buffer.from('storage/file-bank', 'utf8'),
        },
      ],
    );
    expect(findOwnFile).toHaveBeenCalledTimes(5);
    expect(read).toHaveBeenCalledTimes(5);
    expect(insertEmailSend).toHaveBeenCalledOnce();
    expect(send.mock.invocationCallOrder[0]).toBeLessThan(
      insertEmailSend.mock.invocationCallOrder[0] ?? 0,
    );
    const [registrationId, sentAt, recipient] =
      insertEmailSend.mock.calls[0] ?? [];
    expect(registrationId).toBe('reg-1');
    expect(sentAt).toBeInstanceOf(Date);
    expect(sentAt?.getTime()).toBeGreaterThanOrEqual(before);
    expect(sentAt?.getTime()).toBeLessThanOrEqual(after);
    expect(recipient).toBe('zello@exemplo.com');
  });

  it('reenvio acrescenta outra linha sem apagar o histórico', async () => {
    const view = registrationForSend();
    findOwn.mockResolvedValue(view);
    stubOwnedFilesForSend();
    send.mockResolvedValue('zello@exemplo.com');
    insertEmailSend
      .mockResolvedValueOnce({
        id: '22222222-3333-4444-8555-666666666661',
        sent_at: '2026-12-11T18:40:00.000Z',
        recipient: 'zello@exemplo.com',
      })
      .mockResolvedValueOnce({
        id: '22222222-3333-4444-8555-666666666662',
        sent_at: '2026-12-11T18:41:00.000Z',
        recipient: 'zello@exemplo.com',
      });

    await service.sendOwn('user-1');
    await service.sendOwn('user-1');

    expect(insertEmailSend).toHaveBeenCalledTimes(2);
    expect(insertEmailSend.mock.calls[0]?.[0]).toBe('reg-1');
    expect(insertEmailSend.mock.calls[1]?.[0]).toBe('reg-1');
  });

  it('cenário 5: lê o binário do próprio arquivo sem storage_key', async () => {
    const bytes = Buffer.alloc(184320, 7);
    findOwnFile.mockResolvedValue({
      id: '11111111-2222-4333-8444-555555555552',
      storageKey: 'chave-no-disco',
      mimeType: 'application/pdf',
      originalFilename: 'cartao-cnpj.pdf',
      sizeBytes: 184320,
    });
    read.mockResolvedValue(bytes);

    const download = await service.readOwnFile(
      'user-1',
      '11111111-2222-4333-8444-555555555552',
    );

    expect(download).toEqual({
      content: bytes,
      mimeType: 'application/pdf',
      originalFilename: 'cartao-cnpj.pdf',
      sizeBytes: 184320,
    });
    expect(JSON.stringify(download)).not.toMatch(/storage_key|storageKey/);
    expect(findOwnFile).toHaveBeenCalledWith(
      'user-1',
      '11111111-2222-4333-8444-555555555552',
    );
    expect(read).toHaveBeenCalledWith('chave-no-disco');
  });

  it('cenário 6: arquivo alheio ou inexistente responde 404 unificado', async () => {
    findOwnFile.mockResolvedValue(null);

    await expect(
      service.readOwnFile('user-1', 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'),
    ).rejects.toEqual(new ResourceNotFoundException('Arquivo não encontrado.'));
    expect(read).not.toHaveBeenCalled();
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
      ['11222333000181', '52998224725', null],
    );
    expect(query.mock.calls[0]?.[0]).toContain(
      'legal_representatives.cpf = $2',
    );
    expect(query.mock.calls[0]?.[0]).toContain(
      'IS DISTINCT FROM $3::uuid',
    );
  });

  it('ignora o próprio registration_id na checagem de CNPJ/CPF', async () => {
    query.mockResolvedValue({ rows: [{ cnpj_taken: false, cpf_taken: false }] });

    await expect(
      repository.findTakenIdentifiers(
        '11222333000181',
        '52998224725',
        '8d2c1f40-6b1e-4a7c-9f30-1c2b3a4d5e6f',
      ),
    ).resolves.toEqual({ cnpj: false, cpf: false });
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('IS DISTINCT FROM $3::uuid'),
      [
        '11222333000181',
        '52998224725',
        '8d2c1f40-6b1e-4a7c-9f30-1c2b3a4d5e6f',
      ],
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

  it('FailingRegistrationWriter.update falha como o write', () => {
    const writer = new FailingRegistrationWriter();
    expect(() => writer.update()).toThrow(
      'A gravação do cadastro não concluiu.',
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
    await expect(store.read(stored?.storageKey ?? '')).resolves.toEqual(
      Buffer.from('foto'),
    );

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
    {} as RegistrationEmailSender,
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

describe('RegistrationService.updateOwn', () => {
  const findOwn = vi.fn<(userId: string) => Promise<unknown>>();
  const findTakenIdentifiers =
    vi.fn<
      (
        cnpj: string,
        cpf: string,
        excludeRegistrationId?: string,
      ) => Promise<{ cnpj: boolean; cpf: boolean }>
    >();
  const inTransaction = vi.fn();
  const saveAll = vi.fn<(parts: unknown[]) => Promise<SavedFile[]>>();
  const discard = vi.fn<(saved: readonly SavedFile[]) => Promise<void>>();
  const update = vi.fn();
  const service = new RegistrationService(
    {
      findOwn,
      findTakenIdentifiers,
      inTransaction,
    } as unknown as RegistrationRepository,
    { saveAll, discard } as unknown as FileStore,
    { update } as unknown as RegistrationWriter,
    {} as RegistrationEmailSender,
  );

  beforeEach(() => {
    findOwn.mockReset();
    findTakenIdentifiers.mockReset();
    inTransaction.mockReset();
    saveAll.mockReset();
    discard.mockReset();
    update.mockReset();
    discard.mockResolvedValue(undefined);
    findOwn.mockResolvedValue({
      id: '8d2c1f40-6b1e-4a7c-9f30-1c2b3a4d5e6f',
      company: { legal_name: 'Padaria Exemplo Ltda' },
    });
    findTakenIdentifiers.mockResolvedValue({ cnpj: false, cpf: false });
    inTransaction.mockImplementation(
      async (callback: (client: object) => unknown) => callback({}),
    );
  });

  it('responde 404 sem cadastro e não grava', async () => {
    findOwn.mockResolvedValue(null);

    await expect(
      service.updateOwn('user-1', registrationUpdateInput()),
    ).rejects.toEqual(
      new ResourceNotFoundException('Cadastro não encontrado.'),
    );
    expect(findTakenIdentifiers).not.toHaveBeenCalled();
    expect(saveAll).not.toHaveBeenCalled();
    expect(inTransaction).not.toHaveBeenCalled();
  });

  it('ignora o próprio cadastro na checagem de conflito', async () => {
    const view = {
      id: '8d2c1f40-6b1e-4a7c-9f30-1c2b3a4d5e6f',
      company: { legal_name: 'Padaria Exemplo Atualizada Ltda' },
    };
    update.mockResolvedValue({ view, obsoleteFiles: [] });

    await expect(
      service.updateOwn('user-1', registrationUpdateInput()),
    ).resolves.toBe(view);
    expect(findTakenIdentifiers).toHaveBeenCalledWith(
      '11222333000181',
      '52998224725',
      '8d2c1f40-6b1e-4a7c-9f30-1c2b3a4d5e6f',
    );
    expect(saveAll).not.toHaveBeenCalled();
    expect(discard).toHaveBeenCalledWith([]);
  });

  it('conflito de CNPJ de outro cadastro não grava', async () => {
    findTakenIdentifiers.mockResolvedValue({ cnpj: true, cpf: false });

    await expect(
      service.updateOwn('user-1', registrationUpdateInput()),
    ).rejects.toEqual(new CnpjConflictException());
    expect(saveAll).not.toHaveBeenCalled();
    expect(inTransaction).not.toHaveBeenCalled();
  });

  it('troca só o arquivo enviado e descarta o binário antigo após commit', async () => {
    const newFile = saved('cnpj-novo');
    const obsolete = saved('cnpj-antigo');
    const view = {
      id: '8d2c1f40-6b1e-4a7c-9f30-1c2b3a4d5e6f',
      documents: [{ document_type: 'cnpj_card', file: { id: 'novo' } }],
    };
    saveAll.mockResolvedValue([newFile]);
    update.mockResolvedValue({ view, obsoleteFiles: [obsolete] });

    const input = registrationUpdateInput({
      documents: {
        cnpj_card: {
          filename: 'cartao-cnpj-atualizado.pdf',
          mimeType: 'application/pdf',
          content: Buffer.from('%PDF-1.4'),
        },
      },
    });

    await expect(service.updateOwn('user-1', input)).resolves.toBe(view);
    expect(saveAll).toHaveBeenCalledOnce();
    expect(update).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        documents: { cnpj_card: newFile },
        legal_representative: expect.not.objectContaining({
          photo: expect.anything(),
        }),
      }),
    );
    expect(discard).toHaveBeenCalledWith([obsolete]);
  });

  it('cenário 11: writer falho responde persist_failed e descarta só os novos', async () => {
    const newFile = saved('cnpj-novo');
    saveAll.mockResolvedValue([newFile]);
    inTransaction.mockImplementation(async () => {
      throw new Error('A gravação do cadastro não concluiu.');
    });

    const input = registrationUpdateInput({
      documents: {
        cnpj_card: {
          filename: 'cartao-cnpj-atualizado.pdf',
          mimeType: 'application/pdf',
          content: Buffer.from('%PDF-1.4'),
        },
      },
    });

    await expect(service.updateOwn('user-1', input)).rejects.toEqual(
      new PersistFailedException(),
    );
    expect(discard).toHaveBeenCalledWith([newFile]);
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

function registrationUpdateInput(
  overrides: {
    documents?: RegistrationUpdateInput['documents'];
  } = {},
): RegistrationUpdateInput {
  const base = registrationInput();
  return {
    company: base.company,
    address: base.address,
    legal_representative: {
      full_name: base.legal_representative.full_name,
      cpf: base.legal_representative.cpf,
      rg: base.legal_representative.rg,
      birth_date: base.legal_representative.birth_date,
      role: base.legal_representative.role,
    },
    bank_account: base.bank_account,
    documents: overrides.documents ?? {},
  };
}
