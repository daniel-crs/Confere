import nodemailer from 'nodemailer';
import type { RegistrationView } from './registration.repository.js';

export const EMAIL_SENDER_PROCESS_ENV = 'CONFERE_EMAIL_SENDER';
export const FAILING_EMAIL_SENDER = 'fail';
export const EMAIL_RECIPIENT_PROCESS_ENV = 'CONFERE_EMAIL_RECIPIENT';
export const SMTP_TRANSPORT_PROCESS_ENV = 'CONFERE_SMTP_TRANSPORT';
export const SMTP_JSON_TRANSPORT = 'json';
export const SMTP_HOST_PROCESS_ENV = 'CONFERE_SMTP_HOST';
export const SMTP_PORT_PROCESS_ENV = 'CONFERE_SMTP_PORT';
export const SMTP_USER_PROCESS_ENV = 'CONFERE_SMTP_USER';
export const SMTP_PASS_PROCESS_ENV = 'CONFERE_SMTP_PASS';
export const SMTP_FROM_PROCESS_ENV = 'CONFERE_SMTP_FROM';

const DEFAULT_SMTP_PORT = 587;
const EMAIL_SEND_DID_NOT_COMPLETE = 'O envio do cadastro não concluiu.';

export type RegistrationEmailAttachment = {
  filename: string;
  contentType: string;
  content: Buffer;
};

export abstract class RegistrationEmailSender {
  abstract send(
    registration: RegistrationView,
    attachments: readonly RegistrationEmailAttachment[],
  ): Promise<string>;
}

export class DefaultRegistrationEmailSender extends RegistrationEmailSender {
  async send(
    registration: RegistrationView,
    attachments: readonly RegistrationEmailAttachment[],
  ): Promise<string> {
    const recipient = process.env[EMAIL_RECIPIENT_PROCESS_ENV];
    if (typeof recipient !== 'string' || recipient.length === 0) {
      throw new Error(EMAIL_SEND_DID_NOT_COMPLETE);
    }

    const from = process.env[SMTP_FROM_PROCESS_ENV] ?? recipient;
    const listed = listAttachments(registration, attachments);
    const subject = emailSubject(registration);
    const text = emailTextBody(registration, listed);
    const html = emailHtmlBody(registration, listed);

    try {
      const transport = createTransport();
      await transport.sendMail({
        from,
        to: recipient,
        subject,
        text,
        html,
        attachments: listed.map((attachment) => ({
          filename: attachment.filename,
          contentType: attachment.contentType,
          content: attachment.content,
          ...(attachment.cid
            ? { cid: attachment.cid, contentDisposition: 'inline' as const }
            : {}),
        })),
      });
    } catch {
      throw new Error(EMAIL_SEND_DID_NOT_COMPLETE);
    }

    return recipient;
  }
}

export class FailingRegistrationEmailSender extends RegistrationEmailSender {
  send(
    _registration: RegistrationView,
    _attachments: readonly RegistrationEmailAttachment[],
  ): Promise<string> {
    throw new Error(EMAIL_SEND_DID_NOT_COMPLETE);
  }
}

export function registrationEmailSenderFromProcess(): RegistrationEmailSender {
  if (process.env[EMAIL_SENDER_PROCESS_ENV] === FAILING_EMAIL_SENDER) {
    return new FailingRegistrationEmailSender();
  }
  return new DefaultRegistrationEmailSender();
}

function createTransport() {
  if (process.env[SMTP_TRANSPORT_PROCESS_ENV] === SMTP_JSON_TRANSPORT) {
    return nodemailer.createTransport({ jsonTransport: true });
  }

  const host = process.env[SMTP_HOST_PROCESS_ENV];
  if (typeof host !== 'string' || host.length === 0) {
    throw new Error(EMAIL_SEND_DID_NOT_COMPLETE);
  }

  const port = smtpPort();
  const user = process.env[SMTP_USER_PROCESS_ENV];
  const pass = process.env[SMTP_PASS_PROCESS_ENV];

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth:
      typeof user === 'string' &&
      user.length > 0 &&
      typeof pass === 'string' &&
      pass.length > 0
        ? { user, pass }
        : undefined,
  });
}

function smtpPort(): number {
  const raw = process.env[SMTP_PORT_PROCESS_ENV];
  if (typeof raw !== 'string' || raw.length === 0) {
    return DEFAULT_SMTP_PORT;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : DEFAULT_SMTP_PORT;
}

function emailSubject(registration: RegistrationView): string {
  return `Cadastro Confere — ${registration.company.legal_name} (${registration.company.cnpj})`;
}

const PHOTO_LABEL = 'Foto do representante legal';

const DOCUMENT_LABELS: Record<string, string> = {
  cnpj_card: 'Cartão CNPJ',
  company_address_proof: 'Comprovante de endereço da empresa',
  legal_rep_id: 'Documento de identidade do representante legal',
  bank_proof: 'Comprovante bancário',
};

type ListedAttachment = RegistrationEmailAttachment & {
  label: string;
  cid?: string;
};

function listAttachments(
  registration: RegistrationView,
  attachments: readonly RegistrationEmailAttachment[],
): ListedAttachment[] {
  const slots = [
    {
      label: PHOTO_LABEL,
      filename: registration.legal_representative.photo.original_filename,
    },
    ...registration.documents.map((document) => ({
      label: DOCUMENT_LABELS[document.document_type] ?? document.document_type,
      filename: document.file.original_filename,
    })),
  ];
  const pending = attachments.map((attachment) => ({
    attachment,
    used: false,
  }));
  const listed: ListedAttachment[] = [];

  for (const slot of slots) {
    const match = pending.find(
      (item) => !item.used && item.attachment.filename === slot.filename,
    );
    if (!match) {
      continue;
    }
    match.used = true;
    listed.push(listedAttachment(match.attachment, slot.label, listed.length));
  }

  for (const item of pending) {
    if (item.used) {
      continue;
    }
    listed.push(
      listedAttachment(
        item.attachment,
        item.attachment.filename,
        listed.length,
      ),
    );
  }

  return listed;
}

function listedAttachment(
  attachment: RegistrationEmailAttachment,
  label: string,
  index: number,
): ListedAttachment {
  if (!isInlineImage(attachment.contentType)) {
    return { ...attachment, label };
  }
  return { ...attachment, label, cid: `anexo-${index}@confere` };
}

function isInlineImage(contentType: string): boolean {
  const type = contentType.split(';')[0]?.trim().toLowerCase();
  return (
    type === 'image/jpeg' ||
    type === 'image/jpg' ||
    type === 'image/png' ||
    type === 'image/gif' ||
    type === 'image/webp'
  );
}

function emailTextBody(
  registration: RegistrationView,
  attachments: readonly ListedAttachment[],
): string {
  const { company, address, legal_representative, bank_account } = registration;
  const lines = [
    'Cadastro Confere',
    '',
    'Empresa',
    `CNPJ: ${company.cnpj}`,
    `Razão social: ${company.legal_name}`,
    `Nome fantasia: ${display(company.trade_name)}`,
    `Data de abertura: ${company.opening_date}`,
    `E-mail: ${company.email}`,
    `Telefone: ${company.phone}`,
    `Site: ${display(company.website)}`,
    '',
    'Endereço',
    `CEP: ${address.postal_code}`,
    `Logradouro: ${address.street}`,
    `Bairro: ${address.neighborhood}`,
    `Cidade: ${address.city}`,
    `UF: ${address.uf}`,
    `Complemento: ${display(address.complement)}`,
    '',
    'Representante legal',
    `Nome: ${legal_representative.full_name}`,
    `CPF: ${legal_representative.cpf}`,
    `RG: ${legal_representative.rg}`,
    `Data de nascimento: ${legal_representative.birth_date}`,
    `Cargo: ${legal_representative.role}`,
    '',
    'Conta bancária',
    `Banco: ${bank_account.bank_name}`,
    `Agência: ${bank_account.agency}`,
    `Conta: ${bank_account.account_number}`,
    `Tipo: ${bank_account.account_type}`,
    `Tipo da chave PIX: ${display(bank_account.pix_key_type)}`,
    `Chave PIX: ${display(bank_account.pix_key)}`,
    ...attachmentTextLines(attachments),
  ];
  return lines.join('\n');
}

function attachmentTextLines(
  attachments: readonly ListedAttachment[],
): string[] {
  if (attachments.length === 0) {
    return [];
  }
  return [
    '',
    'Anexos',
    ...attachments.flatMap((attachment) => [
      attachment.label,
      attachment.filename,
      '',
    ]),
  ];
}

function emailHtmlBody(
  registration: RegistrationView,
  attachments: readonly ListedAttachment[],
): string {
  const { company, address, legal_representative, bank_account } = registration;
  return [
    '<h1>Cadastro Confere</h1>',
    '<h2>Empresa</h2>',
    '<ul>',
    row('CNPJ', company.cnpj),
    row('Razão social', company.legal_name),
    row('Nome fantasia', display(company.trade_name)),
    row('Data de abertura', company.opening_date),
    row('E-mail', company.email),
    row('Telefone', company.phone),
    row('Site', display(company.website)),
    '</ul>',
    '<h2>Endereço</h2>',
    '<ul>',
    row('CEP', address.postal_code),
    row('Logradouro', address.street),
    row('Bairro', address.neighborhood),
    row('Cidade', address.city),
    row('UF', address.uf),
    row('Complemento', display(address.complement)),
    '</ul>',
    '<h2>Representante legal</h2>',
    '<ul>',
    row('Nome', legal_representative.full_name),
    row('CPF', legal_representative.cpf),
    row('RG', legal_representative.rg),
    row('Data de nascimento', legal_representative.birth_date),
    row('Cargo', legal_representative.role),
    '</ul>',
    '<h2>Conta bancária</h2>',
    '<ul>',
    row('Banco', bank_account.bank_name),
    row('Agência', bank_account.agency),
    row('Conta', bank_account.account_number),
    row('Tipo', bank_account.account_type),
    row('Tipo da chave PIX', display(bank_account.pix_key_type)),
    row('Chave PIX', display(bank_account.pix_key)),
    '</ul>',
    ...attachmentHtml(attachments),
  ].join('');
}

function attachmentHtml(attachments: readonly ListedAttachment[]): string[] {
  if (attachments.length === 0) {
    return [];
  }
  return [
    '<h2>Anexos</h2>',
    '<ul>',
    ...attachments.map((attachment) => attachmentItem(attachment)),
    '</ul>',
  ];
}

function attachmentItem(attachment: ListedAttachment): string {
  const label = `<strong>${escapeHtml(attachment.label)}</strong>`;
  const filename = escapeHtml(attachment.filename);
  const image = attachment.cid
    ? `<img src="cid:${attachment.cid}" alt="${escapeHtml(attachment.label)}" style="display:block;width:100%;max-width:560px;height:auto;border:0;margin:8px 0;">`
    : '';
  return `<li style="display:block;margin:0 0 24px 0;">${label}<br>${image}${filename}</li>`;
}

function row(label: string, value: string): string {
  return `<li><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value)}</li>`;
}

function display(value: string | null): string {
  return value ?? '—';
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
