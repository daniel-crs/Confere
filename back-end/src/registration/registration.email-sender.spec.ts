import type { RegistrationView } from './registration.repository.js';

const { sentMessages } = vi.hoisted(() => ({
  sentMessages: [] as Array<{
    text: string;
    html: string;
    attachments: Array<{
      filename: string;
      cid?: string;
      contentDisposition?: string;
    }>;
  }>,
}));

vi.mock('nodemailer', async () => {
  const actual =
    await vi.importActual<typeof import('nodemailer')>('nodemailer');
  return {
    default: {
      ...actual.default,
      createTransport(
        ...args: Parameters<typeof actual.default.createTransport>
      ) {
        const transport = actual.default.createTransport(...args);
        const sendMail = transport.sendMail.bind(transport);
        transport.sendMail = ((mail, callback) => {
          sentMessages.push(mail as (typeof sentMessages)[number]);
          return sendMail(mail, callback);
        }) as typeof transport.sendMail;
        return transport;
      },
    },
  };
});

import {
  DefaultRegistrationEmailSender,
  EMAIL_RECIPIENT_PROCESS_ENV,
  EMAIL_SENDER_PROCESS_ENV,
  FAILING_EMAIL_SENDER,
  FailingRegistrationEmailSender,
  SMTP_FROM_PROCESS_ENV,
  SMTP_JSON_TRANSPORT,
  SMTP_TRANSPORT_PROCESS_ENV,
  registrationEmailSenderFromProcess,
  type RegistrationEmailAttachment,
} from './registration.email-sender.js';

const registration = {
  id: 'cadastro',
  company: {
    cnpj: '12.345.678/0001-90',
    legal_name: 'Empresa Exemplo LTDA',
    trade_name: 'Exemplo',
    opening_date: '2020-01-15',
    email: 'contato@exemplo.example',
    phone: '11999990000',
    website: null,
  },
  address: {
    postal_code: '01310-100',
    street: 'Av. Paulista',
    neighborhood: 'Bela Vista',
    city: 'São Paulo',
    uf: 'SP',
    complement: null,
  },
  legal_representative: {
    full_name: 'Maria Silva',
    cpf: '123.456.789-09',
    rg: '12.345.678-9',
    birth_date: '1990-05-20',
    role: 'Sócia',
    photo: {
      id: 'foto',
      mime_type: 'image/jpeg',
      original_filename: 'foto.jpg',
      size_bytes: 10,
    },
  },
  bank_account: {
    bank_name: 'Banco Exemplo',
    agency: '0001',
    account_number: '12345-6',
    account_type: 'checking',
    pix_key_type: 'email',
    pix_key: 'pix@exemplo.example',
  },
  documents: [],
} as unknown as RegistrationView;

const attachments: RegistrationEmailAttachment[] = [
  {
    filename: 'foto.jpg',
    contentType: 'image/jpeg',
    content: Buffer.from('foto'),
  },
  {
    filename: 'cnpj.pdf',
    contentType: 'application/pdf',
    content: Buffer.from('cnpj'),
  },
];

const smtpEnvNames = [
  EMAIL_SENDER_PROCESS_ENV,
  EMAIL_RECIPIENT_PROCESS_ENV,
  SMTP_TRANSPORT_PROCESS_ENV,
  SMTP_FROM_PROCESS_ENV,
] as const;

describe('registrationEmailSenderFromProcess', () => {
  it('com jsonTransport e recipient, resolve e envia com anexos', async () => {
    const previous = snapshot(smtpEnvNames);
    delete process.env[EMAIL_SENDER_PROCESS_ENV];
    process.env[EMAIL_RECIPIENT_PROCESS_ENV] = 'equipe@zello.example';
    process.env[SMTP_TRANSPORT_PROCESS_ENV] = SMTP_JSON_TRANSPORT;
    process.env[SMTP_FROM_PROCESS_ENV] = 'confere@zello.example';
    try {
      const sender = registrationEmailSenderFromProcess();
      expect(sender).toBeInstanceOf(DefaultRegistrationEmailSender);
      await expect(sender.send(registration, attachments)).resolves.toBe(
        'equipe@zello.example',
      );
      process.env[EMAIL_RECIPIENT_PROCESS_ENV] = 'segundo@zello.example';
      await expect(sender.send(registration, attachments)).resolves.toBe(
        'segundo@zello.example',
      );
    } finally {
      restoreAll(previous);
    }
  });

  it('lista cada anexo na vertical com o texto do documento', async () => {
    const previous = snapshot(smtpEnvNames);
    delete process.env[EMAIL_SENDER_PROCESS_ENV];
    process.env[EMAIL_RECIPIENT_PROCESS_ENV] = 'equipe@zello.example';
    process.env[SMTP_TRANSPORT_PROCESS_ENV] = SMTP_JSON_TRANSPORT;
    process.env[SMTP_FROM_PROCESS_ENV] = 'confere@zello.example';
    const withDocuments = {
      ...registration,
      documents: [
        {
          document_type: 'cnpj_card',
          file: { original_filename: 'cnpj.pdf' },
        },
      ],
    } as unknown as RegistrationView;
    sentMessages.length = 0;
    try {
      const sender = registrationEmailSenderFromProcess();
      await sender.send(withDocuments, attachments);
      const message = sentMessages[0];
      expect(message?.text).toContain(
        [
          'Anexos',
          'Foto do representante legal',
          'foto.jpg',
          '',
          'Cartão CNPJ',
          'cnpj.pdf',
        ].join('\n'),
      );
      expect(message?.html).toContain('<h2>Anexos</h2><ul>');
      expect(message?.html).toContain(
        '<li style="display:block;margin:0 0 24px 0;"><strong>Foto do representante legal</strong><br><img src="cid:anexo-0@confere" alt="Foto do representante legal" style="display:block;width:100%;max-width:560px;height:auto;border:0;margin:8px 0;">foto.jpg</li>',
      );
      expect(message?.html).toContain(
        '<li style="display:block;margin:0 0 24px 0;"><strong>Cartão CNPJ</strong><br>cnpj.pdf</li>',
      );
      expect(message?.html.indexOf('Foto do representante legal')).toBeLessThan(
        message?.html.indexOf('Cartão CNPJ') ?? -1,
      );
      expect(message?.html).not.toContain('inline-block');
      expect(message?.attachments[0]).toMatchObject({
        filename: 'foto.jpg',
        cid: 'anexo-0@confere',
        contentDisposition: 'inline',
      });
      expect(message?.attachments[1]).toMatchObject({
        filename: 'cnpj.pdf',
      });
      expect(message?.attachments[1]?.cid).toBeUndefined();
    } finally {
      restoreAll(previous);
    }
  });

  it('não conclui quando o recipient está ausente ou vazio', async () => {
    const previous = snapshot(smtpEnvNames);
    delete process.env[EMAIL_SENDER_PROCESS_ENV];
    delete process.env[EMAIL_RECIPIENT_PROCESS_ENV];
    process.env[SMTP_TRANSPORT_PROCESS_ENV] = SMTP_JSON_TRANSPORT;
    try {
      const sender = registrationEmailSenderFromProcess();
      await expect(sender.send(registration, attachments)).rejects.toThrow(
        'O envio do cadastro não concluiu.',
      );
      process.env[EMAIL_RECIPIENT_PROCESS_ENV] = '';
      await expect(sender.send(registration, attachments)).rejects.toThrow(
        'O envio do cadastro não concluiu.',
      );
    } finally {
      restoreAll(previous);
    }
  });

  it('escolhe o sender que falha na criação do provider', () => {
    const previous = snapshot(smtpEnvNames);
    process.env[EMAIL_SENDER_PROCESS_ENV] = FAILING_EMAIL_SENDER;
    process.env[EMAIL_RECIPIENT_PROCESS_ENV] = 'equipe@zello.example';
    try {
      const sender = registrationEmailSenderFromProcess();
      expect(sender).toBeInstanceOf(FailingRegistrationEmailSender);
      delete process.env[EMAIL_SENDER_PROCESS_ENV];
      expect(() => sender.send(registration, attachments)).toThrow(
        'O envio do cadastro não concluiu.',
      );
    } finally {
      restoreAll(previous);
    }
    expect(registrationEmailSenderFromProcess()).toBeInstanceOf(
      DefaultRegistrationEmailSender,
    );
  });
});

function snapshot(names: readonly string[]): Map<string, string | undefined> {
  return new Map(names.map((name) => [name, process.env[name]]));
}

function restoreAll(previous: Map<string, string | undefined>): void {
  for (const [name, value] of previous) {
    if (value === undefined) {
      delete process.env[name];
      continue;
    }
    process.env[name] = value;
  }
}
