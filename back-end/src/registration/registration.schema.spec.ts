import { parseMultipartBody } from './registration.multipart.js';
import {
  MAX_REGISTRATION_FILE_BYTES,
  registrationSchema,
  registrationUpdateSchema,
  type UploadedPart,
} from './registration.schema.js';

describe('registrationSchema', () => {
  it('normaliza o agregado de exemplo', () => {
    const parsed = registrationSchema.parse(exampleParts());

    expect(parsed.company).toEqual({
      cnpj: '11222333000181',
      legal_name: 'Padaria Exemplo Ltda',
      trade_name: 'Padaria Exemplo',
      opening_date: '2014-05-12',
      email: 'contato@padariaexemplo.com.br',
      phone: '11987654321',
      website: 'https://padariaexemplo.com.br',
    });
    expect(parsed.address).toEqual({
      postal_code: '01310100',
      street: 'Avenida Paulista',
      neighborhood: 'Bela Vista',
      city: 'São Paulo',
      uf: 'SP',
      complement: 'Sala 12',
    });
    expect(parsed.legal_representative.cpf).toBe('52998224725');
    expect(parsed.legal_representative.photo.filename).toBe('foto-3x4.jpg');
    expect(parsed.bank_account.pix_key_type).toBe('email');
    expect(parsed.documents.cnpj_card.filename).toBe('cartao-cnpj.pdf');
  });

  it('grava null quando o opcional falta ou vem vazio', () => {
    const omitted = exampleParts();
    delete omitted['company.trade_name'];
    delete omitted['company.website'];
    delete omitted['address.complement'];
    delete omitted['bank_account.pix_key_type'];
    delete omitted['bank_account.pix_key'];
    const empty = exampleParts({
      'company.trade_name': '   ',
      'company.website': '',
      'address.complement': ' ',
      'bank_account.pix_key_type': '',
      'bank_account.pix_key': '  ',
    });

    for (const parts of [omitted, empty]) {
      const parsed = registrationSchema.parse(parts);
      expect(parsed.company.trade_name).toBeNull();
      expect(parsed.company.website).toBeNull();
      expect(parsed.address.complement).toBeNull();
      expect(parsed.bank_account.pix_key_type).toBeNull();
      expect(parsed.bank_account.pix_key).toBeNull();
    }
  });

  it('tira espaços da razão social e grava a UF em maiúsculas', () => {
    const parsed = registrationSchema.parse(
      exampleParts({
        'company.legal_name': '  Padaria Exemplo Ltda  ',
        'address.uf': 'sp',
      }),
    );

    expect(parsed.company.legal_name).toBe('Padaria Exemplo Ltda');
    expect(parsed.address.uf).toBe('SP');
    expect(
      fieldMessages(exampleParts({ 'company.legal_name': '   ' })),
    ).toEqual(
      expect.arrayContaining([
        { name: 'company.legal_name', message: 'Campo obrigatório.' },
      ]),
    );
  });

  it('aceita PDF no limite e recusa um byte acima', () => {
    const accepted = registrationSchema.parse(
      exampleParts({
        'legal_representative.photo': file(
          'foto-3x4.pdf',
          'application/pdf',
          Buffer.alloc(MAX_REGISTRATION_FILE_BYTES),
        ),
      }),
    );
    expect(accepted.legal_representative.photo.content.length).toBe(
      MAX_REGISTRATION_FILE_BYTES,
    );
    expect(accepted.legal_representative.photo.mimeType).toBe(
      'application/pdf',
    );
    expect(
      fieldMessages(
        exampleParts({
          'documents.legal_rep_id': file(
            'identidade.png',
            'image/png',
            Buffer.alloc(MAX_REGISTRATION_FILE_BYTES + 1),
          ),
        }),
      ),
    ).toEqual(
      expect.arrayContaining([
        {
          name: 'documents.legal_rep_id',
          message: 'O arquivo excede 10 MB.',
        },
      ]),
    );
  });

  it('recusa declaração diferente de true', () => {
    for (const truth of ['false', undefined, 'yes'] as const) {
      const parts = exampleParts();
      if (truth === undefined) {
        delete parts.truth_declared;
      } else {
        parts.truth_declared = truth;
      }
      expect(fieldMessages(parts)).toEqual(
        expect.arrayContaining([
          {
            name: 'truth_declared',
            message: 'A declaração de veracidade é obrigatória.',
          },
        ]),
      );
    }
  });

  it('reúne CNPJ vazio e e-mail inválido, e cada formato recusado', () => {
    expect(
      fieldMessages(
        exampleParts({
          'company.cnpj': '',
          'company.email': 'sem-arroba',
        }),
      ),
    ).toEqual(
      expect.arrayContaining([
        { name: 'company.cnpj', message: 'Campo obrigatório.' },
        { name: 'company.email', message: 'E-mail inválido.' },
      ]),
    );
    expect(fieldMessages(exampleParts({ 'company.cnpj': '123' }))).toEqual(
      expect.arrayContaining([
        { name: 'company.cnpj', message: 'CNPJ inválido.' },
      ]),
    );
    expect(
      fieldMessages(exampleParts({ 'legal_representative.cpf': '123' })),
    ).toEqual(
      expect.arrayContaining([
        { name: 'legal_representative.cpf', message: 'CPF inválido.' },
      ]),
    );
    expect(
      fieldMessages(exampleParts({ 'address.postal_code': '123' })),
    ).toEqual(
      expect.arrayContaining([
        { name: 'address.postal_code', message: 'CEP inválido.' },
      ]),
    );
    expect(
      fieldMessages(exampleParts({ 'company.opening_date': '12-05-2014' })),
    ).toEqual(
      expect.arrayContaining([
        { name: 'company.opening_date', message: 'Data inválida.' },
      ]),
    );
    expect(fieldMessages(exampleParts({ 'address.uf': 'SPP' }))).toEqual(
      expect.arrayContaining([{ name: 'address.uf', message: 'UF inválida.' }]),
    );
    expect(
      fieldMessages(exampleParts({ 'bank_account.account_type': 'corrente' })),
    ).toEqual(
      expect.arrayContaining([
        { name: 'bank_account.account_type', message: 'Valor inválido.' },
      ]),
    );
  });

  it('recusa arquivo ausente, tipo errado ou vazio', () => {
    const missingPhoto = exampleParts();
    delete missingPhoto['legal_representative.photo'];
    expect(fieldMessages(missingPhoto)).toEqual(
      expect.arrayContaining([
        { name: 'legal_representative.photo', message: 'Arquivo obrigatório.' },
      ]),
    );

    const missingBank = exampleParts();
    delete missingBank['documents.bank_proof'];
    expect(fieldMessages(missingBank)).toEqual(
      expect.arrayContaining([
        { name: 'documents.bank_proof', message: 'Arquivo obrigatório.' },
      ]),
    );
    expect(
      fieldMessages(
        exampleParts({
          'documents.cnpj_card': file(
            'cartao-cnpj.pdf',
            'text/plain',
            Buffer.from('texto'),
          ),
        }),
      ),
    ).toEqual(
      expect.arrayContaining([
        {
          name: 'documents.cnpj_card',
          message: 'O arquivo deve ser PDF, JPG ou PNG.',
        },
      ]),
    );
    expect(
      fieldMessages(
        exampleParts({
          'documents.bank_proof': file(
            'comprovante-bancario.jpg',
            'image/jpeg',
            Buffer.alloc(0),
          ),
        }),
      ),
    ).toEqual(
      expect.arrayContaining([
        { name: 'documents.bank_proof', message: 'Arquivo vazio.' },
      ]),
    );
  });

  it('recusa PIX pela metade e parte desconhecida', () => {
    const withoutKey = exampleParts();
    delete withoutKey['bank_account.pix_key'];
    expect(fieldMessages(withoutKey)).toEqual(
      expect.arrayContaining([
        {
          name: 'bank_account.pix_key',
          message: 'Informe o tipo e a chave PIX, ou omita os dois.',
        },
      ]),
    );
    expect(
      registrationSchema.safeParse({ ...exampleParts(), extra: '1' }).success,
    ).toBe(false);
  });

  it('continua exigindo os cinco arquivos no POST', () => {
    const withoutFiles = exampleParts();
    for (const name of [
      'legal_representative.photo',
      'documents.cnpj_card',
      'documents.company_address_proof',
      'documents.legal_rep_id',
      'documents.bank_proof',
    ] as const) {
      delete withoutFiles[name];
    }

    expect(fieldMessages(withoutFiles)).toEqual(
      expect.arrayContaining([
        { name: 'legal_representative.photo', message: 'Arquivo obrigatório.' },
        { name: 'documents.cnpj_card', message: 'Arquivo obrigatório.' },
        {
          name: 'documents.company_address_proof',
          message: 'Arquivo obrigatório.',
        },
        { name: 'documents.legal_rep_id', message: 'Arquivo obrigatório.' },
        { name: 'documents.bank_proof', message: 'Arquivo obrigatório.' },
      ]),
    );
  });
});

describe('registrationUpdateSchema', () => {
  it('aceita os cinco arquivos omitidos', () => {
    const withoutFiles = exampleParts();
    for (const name of [
      'legal_representative.photo',
      'documents.cnpj_card',
      'documents.company_address_proof',
      'documents.legal_rep_id',
      'documents.bank_proof',
    ] as const) {
      delete withoutFiles[name];
    }

    const parsed = registrationUpdateSchema.parse(withoutFiles);
    expect(parsed.legal_representative.photo).toBeUndefined();
    expect(parsed.documents.cnpj_card).toBeUndefined();
    expect(parsed.documents.company_address_proof).toBeUndefined();
    expect(parsed.documents.legal_rep_id).toBeUndefined();
    expect(parsed.documents.bank_proof).toBeUndefined();
    expect(parsed.company.legal_name).toBe('Padaria Exemplo Ltda');
  });

  it('recusa declaração diferente de true', () => {
    for (const truth of ['false', undefined, 'yes'] as const) {
      const parts = exampleParts();
      for (const name of [
        'legal_representative.photo',
        'documents.cnpj_card',
        'documents.company_address_proof',
        'documents.legal_rep_id',
        'documents.bank_proof',
      ] as const) {
        delete parts[name];
      }
      if (truth === undefined) {
        delete parts.truth_declared;
      } else {
        parts.truth_declared = truth;
      }
      expect(updateFieldMessages(parts)).toEqual(
        expect.arrayContaining([
          {
            name: 'truth_declared',
            message: 'A declaração de veracidade é obrigatória.',
          },
        ]),
      );
    }
  });

  it('valida MIME e tamanho quando o arquivo é enviado', () => {
    expect(
      updateFieldMessages(
        exampleParts({
          'documents.cnpj_card': file(
            'cartao-cnpj.pdf',
            'text/plain',
            Buffer.from('texto'),
          ),
        }),
      ),
    ).toEqual(
      expect.arrayContaining([
        {
          name: 'documents.cnpj_card',
          message: 'O arquivo deve ser PDF, JPG ou PNG.',
        },
      ]),
    );
    expect(
      updateFieldMessages(
        exampleParts({
          'documents.legal_rep_id': file(
            'identidade.png',
            'image/png',
            Buffer.alloc(MAX_REGISTRATION_FILE_BYTES + 1),
          ),
        }),
      ),
    ).toEqual(
      expect.arrayContaining([
        {
          name: 'documents.legal_rep_id',
          message: 'O arquivo excede 10 MB.',
        },
      ]),
    );

    const accepted = registrationUpdateSchema.parse(
      exampleParts({
        'documents.cnpj_card': file(
          'cartao-cnpj-atualizado.pdf',
          'application/pdf',
          Buffer.from('novo'),
        ),
      }),
    );
    expect(accepted.documents.cnpj_card?.filename).toBe(
      'cartao-cnpj-atualizado.pdf',
    );
  });

  it('recusa texto obrigatório omitido', () => {
    const parts = exampleParts({ 'company.legal_name': '' });
    for (const name of [
      'legal_representative.photo',
      'documents.cnpj_card',
      'documents.company_address_proof',
      'documents.legal_rep_id',
      'documents.bank_proof',
    ] as const) {
      delete parts[name];
    }
    expect(updateFieldMessages(parts)).toEqual(
      expect.arrayContaining([
        { name: 'company.legal_name', message: 'Campo obrigatório.' },
      ]),
    );
  });
});

describe('parseMultipartBody', () => {
  it('lê texto e arquivo, inclusive no limite do parser', () => {
    const small = parseMultipartBody(
      multipartBody('foto'),
      'multipart/form-data; boundary=bound',
    );
    expect(small['company.cnpj']).toBe('11.222.333/0001-81');
    expect(small['legal_representative.photo']).toMatchObject({
      filename: 'foto-3x4.jpg',
      mimeType: 'image/jpeg',
    });

    const oversized = Buffer.alloc(MAX_REGISTRATION_FILE_BYTES + 1, 7);
    const parsed = parseMultipartBody(
      multipartBody(oversized),
      'multipart/form-data; boundary=bound',
    );
    const photo = parsed['legal_representative.photo'];
    expect(Buffer.isBuffer((photo as UploadedPart).content)).toBe(true);
    expect((photo as UploadedPart).content.length).toBe(
      MAX_REGISTRATION_FILE_BYTES + 1,
    );
  });
});

function exampleParts(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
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
    'legal_representative.photo': file(
      'foto-3x4.jpg',
      'image/jpeg',
      Buffer.from('foto'),
    ),
    'bank_account.bank_name': 'Banco do Brasil',
    'bank_account.agency': '1234-5',
    'bank_account.account_number': '123456-7',
    'bank_account.account_type': 'checking',
    'bank_account.pix_key_type': 'email',
    'bank_account.pix_key': 'contato@padariaexemplo.com.br',
    'documents.cnpj_card': file(
      'cartao-cnpj.pdf',
      'application/pdf',
      Buffer.from('cnpj'),
    ),
    'documents.company_address_proof': file(
      'comprovante-endereco.pdf',
      'application/pdf',
      Buffer.from('endereco'),
    ),
    'documents.legal_rep_id': file(
      'identidade.png',
      'image/png',
      Buffer.from('rg'),
    ),
    'documents.bank_proof': file(
      'comprovante-bancario.jpg',
      'image/jpeg',
      Buffer.from('banco'),
    ),
    truth_declared: 'true',
    ...overrides,
  };
}

function file(
  filename: string,
  mimeType: string,
  content: Buffer,
): UploadedPart {
  return { filename, mimeType, content };
}

function fieldMessages(
  parts: Record<string, unknown>,
): Array<{ name: string; message: string }> {
  return schemaFieldMessages(registrationSchema, parts);
}

function updateFieldMessages(
  parts: Record<string, unknown>,
): Array<{ name: string; message: string }> {
  return schemaFieldMessages(registrationUpdateSchema, parts);
}

function schemaFieldMessages(
  schema: typeof registrationSchema | typeof registrationUpdateSchema,
  parts: Record<string, unknown>,
): Array<{ name: string; message: string }> {
  const parsed = schema.safeParse(parts);
  if (parsed.success) {
    return [];
  }
  return parsed.error.issues.map((issue) => ({
    name: issue.path.map(String).join('.'),
    message: issue.message,
  }));
}

function multipartBody(photo: Buffer | string): Buffer {
  const content = Buffer.isBuffer(photo) ? photo : Buffer.from(photo);
  return Buffer.concat([
    Buffer.from(
      '--bound\r\nContent-Disposition: form-data; name="company.cnpj"\r\n\r\n11.222.333/0001-81\r\n' +
        '--bound\r\nContent-Disposition: form-data; name="legal_representative.photo"; filename="foto-3x4.jpg"\r\n' +
        'Content-Type: image/jpeg\r\n\r\n',
    ),
    content,
    Buffer.from('\r\n--bound--\r\n'),
  ]);
}
