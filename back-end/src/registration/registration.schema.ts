import { z } from 'zod';

const REQUIRED_FIELD = 'Campo obrigatório.';
const INVALID_EMAIL = 'E-mail inválido.';
const INVALID_CNPJ = 'CNPJ inválido.';
const INVALID_CPF = 'CPF inválido.';
const INVALID_POSTAL_CODE = 'CEP inválido.';
const INVALID_DATE = 'Data inválida.';
const INVALID_UF = 'UF inválida.';
const INVALID_VALUE = 'Valor inválido.';
const PIX_PAIR = 'Informe o tipo e a chave PIX, ou omita os dois.';
const TRUTH_REQUIRED = 'A declaração de veracidade é obrigatória.';
const FILE_REQUIRED = 'Arquivo obrigatório.';
const FILE_TYPE = 'O arquivo deve ser PDF, JPG ou PNG.';
const FILE_TOO_BIG = 'O arquivo excede 10 MB.';
const FILE_EMPTY = 'Arquivo vazio.';

export const MAX_REGISTRATION_FILE_BYTES = 10_485_760;

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
]);
const ACCOUNT_TYPES = new Set(['checking', 'savings']);
const PIX_KEY_TYPES = new Set(['cpf', 'cnpj', 'email', 'phone', 'random']);
const CNPJ_FIRST_WEIGHTS = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const CNPJ_SECOND_WEIGHTS = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const CPF_FIRST_WEIGHTS = [10, 9, 8, 7, 6, 5, 4, 3, 2];
const CPF_SECOND_WEIGHTS = [11, 10, 9, 8, 7, 6, 5, 4, 3, 2];

const REQUIRED_TEXT_FIELDS = [
  'company.legal_name',
  'company.phone',
  'address.street',
  'address.neighborhood',
  'address.city',
  'legal_representative.full_name',
  'legal_representative.rg',
  'legal_representative.role',
  'bank_account.bank_name',
  'bank_account.agency',
  'bank_account.account_number',
] as const;

const FILE_FIELDS = [
  'legal_representative.photo',
  'documents.cnpj_card',
  'documents.company_address_proof',
  'documents.legal_rep_id',
  'documents.bank_proof',
] as const;

const OPTIONAL_TEXT_FIELDS = [
  'company.trade_name',
  'company.website',
  'address.complement',
] as const;

export type UploadedPart = {
  filename: string;
  mimeType: string;
  content: Buffer;
};

export type AccountType = 'checking' | 'savings';
export type PixKeyType = 'cpf' | 'cnpj' | 'email' | 'phone' | 'random';

type RegistrationTexts = {
  company: {
    cnpj: string;
    legal_name: string;
    trade_name: string | null;
    opening_date: string;
    email: string;
    phone: string;
    website: string | null;
  };
  address: {
    postal_code: string;
    street: string;
    neighborhood: string;
    city: string;
    uf: string;
    complement: string | null;
  };
  legal_representative: {
    full_name: string;
    cpf: string;
    rg: string;
    birth_date: string;
    role: string;
  };
  bank_account: {
    bank_name: string;
    agency: string;
    account_number: string;
    account_type: AccountType;
    pix_key_type: PixKeyType | null;
    pix_key: string | null;
  };
};

export type RegistrationInput = RegistrationTexts & {
  legal_representative: RegistrationTexts['legal_representative'] & {
    photo: UploadedPart;
  };
  documents: {
    cnpj_card: UploadedPart;
    company_address_proof: UploadedPart;
    legal_rep_id: UploadedPart;
    bank_proof: UploadedPart;
  };
};

export type RegistrationUpdateInput = RegistrationTexts & {
  legal_representative: RegistrationTexts['legal_representative'] & {
    photo?: UploadedPart;
  };
  documents: {
    cnpj_card?: UploadedPart;
    company_address_proof?: UploadedPart;
    legal_rep_id?: UploadedPart;
    bank_proof?: UploadedPart;
  };
};

type FieldError = {
  name: string;
  message: string;
};

type PartRecord = Record<string, unknown>;

type SchemaOptions = {
  requireFiles: boolean;
};

function optionalPart() {
  return z.unknown().optional();
}

function buildRegistrationSchema(
  options: SchemaOptions & { requireFiles: true },
): z.ZodType<RegistrationInput>;
function buildRegistrationSchema(
  options: SchemaOptions & { requireFiles: false },
): z.ZodType<RegistrationUpdateInput>;
function buildRegistrationSchema(
  options: SchemaOptions,
): z.ZodType<RegistrationInput | RegistrationUpdateInput> {
  return z
    .strictObject({
      'company.cnpj': optionalPart(),
      'company.legal_name': optionalPart(),
      'company.trade_name': optionalPart(),
      'company.opening_date': optionalPart(),
      'company.email': optionalPart(),
      'company.phone': optionalPart(),
      'company.website': optionalPart(),
      'address.postal_code': optionalPart(),
      'address.street': optionalPart(),
      'address.neighborhood': optionalPart(),
      'address.city': optionalPart(),
      'address.uf': optionalPart(),
      'address.complement': optionalPart(),
      'legal_representative.full_name': optionalPart(),
      'legal_representative.cpf': optionalPart(),
      'legal_representative.rg': optionalPart(),
      'legal_representative.birth_date': optionalPart(),
      'legal_representative.role': optionalPart(),
      'legal_representative.photo': optionalPart(),
      'bank_account.bank_name': optionalPart(),
      'bank_account.agency': optionalPart(),
      'bank_account.account_number': optionalPart(),
      'bank_account.account_type': optionalPart(),
      'bank_account.pix_key_type': optionalPart(),
      'bank_account.pix_key': optionalPart(),
      'documents.cnpj_card': optionalPart(),
      'documents.company_address_proof': optionalPart(),
      'documents.legal_rep_id': optionalPart(),
      'documents.bank_proof': optionalPart(),
      truth_declared: optionalPart(),
    })
    .superRefine((parts, context) => {
      const interpreted = interpretRegistration(parts, options);
      if (!interpreted.accepted) {
        for (const field of interpreted.fields) {
          context.addIssue({
            code: 'custom',
            path: [field.name],
            message: field.message,
          });
        }
      }
    })
    .transform((parts): RegistrationInput | RegistrationUpdateInput => {
      const interpreted = interpretRegistration(parts, options);
      if (!interpreted.accepted) {
        throw new Error('Cadastro recusado chegou ao transform.');
      }
      return interpreted.accepted;
    });
}

export const registrationSchema = buildRegistrationSchema({
  requireFiles: true,
});

export const registrationUpdateSchema = buildRegistrationSchema({
  requireFiles: false,
});

function interpretRegistration(
  input: unknown,
  options: SchemaOptions,
):
  | { accepted: RegistrationInput | RegistrationUpdateInput }
  | { accepted?: undefined; fields: FieldError[] } {
  if (!isPartRecord(input)) {
    return { fields: [{ name: 'body', message: REQUIRED_FIELD }] };
  }
  const fields: FieldError[] = [];
  const texts = readRequiredTexts(input, fields);
  const cnpj = readDigits(
    input,
    'company.cnpj',
    14,
    INVALID_CNPJ,
    fields,
    isValidCnpj,
  );
  const email = readEmail(input, fields);
  const openingDate = readDate(input, 'company.opening_date', fields);
  const postalCode = readDigits(
    input,
    'address.postal_code',
    8,
    INVALID_POSTAL_CODE,
    fields,
    isEightDigits,
  );
  const uf = readUf(input, fields);
  const cpf = readDigits(
    input,
    'legal_representative.cpf',
    11,
    INVALID_CPF,
    fields,
    isValidCpf,
  );
  const birthDate = readDate(input, 'legal_representative.birth_date', fields);
  const accountType = readAccountType(input, fields);
  const pix = readPix(input, fields);
  const files = readFiles(input, fields, options.requireFiles);
  readTruth(input, fields);
  if (fields.length > 0 || !accountType) {
    return { fields };
  }
  const base = {
    company: {
      cnpj,
      legal_name: requiredText(texts, 'company.legal_name'),
      trade_name: optionalText(input, 'company.trade_name'),
      opening_date: openingDate,
      email,
      phone: requiredText(texts, 'company.phone'),
      website: optionalText(input, 'company.website'),
    },
    address: {
      postal_code: postalCode,
      street: requiredText(texts, 'address.street'),
      neighborhood: requiredText(texts, 'address.neighborhood'),
      city: requiredText(texts, 'address.city'),
      uf,
      complement: optionalText(input, 'address.complement'),
    },
    bank_account: {
      bank_name: requiredText(texts, 'bank_account.bank_name'),
      agency: requiredText(texts, 'bank_account.agency'),
      account_number: requiredText(texts, 'bank_account.account_number'),
      account_type: accountType,
      pix_key_type: pix.pix_key_type,
      pix_key: pix.pix_key,
    },
  };
  if (options.requireFiles) {
    return {
      accepted: {
        ...base,
        legal_representative: {
          full_name: requiredText(texts, 'legal_representative.full_name'),
          cpf,
          rg: requiredText(texts, 'legal_representative.rg'),
          birth_date: birthDate,
          role: requiredText(texts, 'legal_representative.role'),
          photo: requiredFile(files, 'legal_representative.photo'),
        },
        documents: {
          cnpj_card: requiredFile(files, 'documents.cnpj_card'),
          company_address_proof: requiredFile(
            files,
            'documents.company_address_proof',
          ),
          legal_rep_id: requiredFile(files, 'documents.legal_rep_id'),
          bank_proof: requiredFile(files, 'documents.bank_proof'),
        },
      } satisfies RegistrationInput,
    };
  }
  return {
    accepted: {
      ...base,
      legal_representative: {
        full_name: requiredText(texts, 'legal_representative.full_name'),
        cpf,
        rg: requiredText(texts, 'legal_representative.rg'),
        birth_date: birthDate,
        role: requiredText(texts, 'legal_representative.role'),
        ...(files['legal_representative.photo']
          ? { photo: files['legal_representative.photo'] }
          : {}),
      },
      documents: {
        ...(files['documents.cnpj_card']
          ? { cnpj_card: files['documents.cnpj_card'] }
          : {}),
        ...(files['documents.company_address_proof']
          ? {
              company_address_proof: files['documents.company_address_proof'],
            }
          : {}),
        ...(files['documents.legal_rep_id']
          ? { legal_rep_id: files['documents.legal_rep_id'] }
          : {}),
        ...(files['documents.bank_proof']
          ? { bank_proof: files['documents.bank_proof'] }
          : {}),
      },
    } satisfies RegistrationUpdateInput,
  };
}

function readRequiredTexts(
  parts: PartRecord,
  fields: FieldError[],
): Record<string, string> {
  const values: Record<string, string> = {};
  for (const name of REQUIRED_TEXT_FIELDS) {
    const value = trimmedText(parts[name]);
    if (!value) {
      fields.push({ name, message: REQUIRED_FIELD });
      continue;
    }
    values[name] = value;
  }
  return values;
}

function readDigits(
  parts: PartRecord,
  name: string,
  length: number,
  invalidMessage: string,
  fields: FieldError[],
  accept: (digits: string) => boolean,
): string {
  const raw = trimmedText(parts[name]);
  if (!raw) {
    fields.push({ name, message: REQUIRED_FIELD });
    return '';
  }
  const digits = raw.replace(/[.\-/]/g, '');
  if (digits.length !== length || !accept(digits)) {
    fields.push({ name, message: invalidMessage });
    return '';
  }
  return digits;
}

function readEmail(parts: PartRecord, fields: FieldError[]): string {
  const value = trimmedText(parts['company.email']);
  if (!value) {
    fields.push({ name: 'company.email', message: REQUIRED_FIELD });
    return '';
  }
  if (!isAcceptedEmail(value)) {
    fields.push({ name: 'company.email', message: INVALID_EMAIL });
    return '';
  }
  return value;
}

function readDate(
  parts: PartRecord,
  name: string,
  fields: FieldError[],
): string {
  const value = trimmedText(parts[name]);
  if (!value) {
    fields.push({ name, message: REQUIRED_FIELD });
    return '';
  }
  if (!isCalendarDate(value)) {
    fields.push({ name, message: INVALID_DATE });
    return '';
  }
  return value;
}

function readUf(parts: PartRecord, fields: FieldError[]): string {
  const value = trimmedText(parts['address.uf']);
  if (!value) {
    fields.push({ name: 'address.uf', message: REQUIRED_FIELD });
    return '';
  }
  if (!/^[A-Za-z]{2}$/.test(value)) {
    fields.push({ name: 'address.uf', message: INVALID_UF });
    return '';
  }
  return value.toUpperCase();
}

function readAccountType(
  parts: PartRecord,
  fields: FieldError[],
): AccountType | undefined {
  const value = trimmedText(parts['bank_account.account_type']);
  if (!value) {
    fields.push({ name: 'bank_account.account_type', message: REQUIRED_FIELD });
    return undefined;
  }
  if (!ACCOUNT_TYPES.has(value)) {
    fields.push({ name: 'bank_account.account_type', message: INVALID_VALUE });
    return undefined;
  }
  return value as AccountType;
}

function readPix(
  parts: PartRecord,
  fields: FieldError[],
): {
  pix_key_type: PixKeyType | null;
  pix_key: string | null;
} {
  const pixKeyType = trimmedText(parts['bank_account.pix_key_type']);
  const pixKey = trimmedText(parts['bank_account.pix_key']);
  if (!pixKeyType && !pixKey) {
    return { pix_key_type: null, pix_key: null };
  }
  if (!pixKeyType || !pixKey) {
    fields.push({
      name: pixKeyType ? 'bank_account.pix_key' : 'bank_account.pix_key_type',
      message: PIX_PAIR,
    });
    return { pix_key_type: null, pix_key: null };
  }
  if (!PIX_KEY_TYPES.has(pixKeyType)) {
    fields.push({ name: 'bank_account.pix_key_type', message: INVALID_VALUE });
    return { pix_key_type: null, pix_key: null };
  }
  return { pix_key_type: pixKeyType as PixKeyType, pix_key: pixKey };
}

function readFiles(
  parts: PartRecord,
  fields: FieldError[],
  requireFiles: boolean,
): Record<string, UploadedPart> {
  const files: Record<string, UploadedPart> = {};
  for (const name of FILE_FIELDS) {
    const file = readFile(parts[name], name, fields, requireFiles);
    if (file) {
      files[name] = file;
    }
  }
  return files;
}

function readFile(
  value: unknown,
  name: string,
  fields: FieldError[],
  requireFiles: boolean,
): UploadedPart | undefined {
  if (value === undefined) {
    if (requireFiles) {
      fields.push({ name, message: FILE_REQUIRED });
    }
    return undefined;
  }
  if (!isUploadedPart(value)) {
    fields.push({ name, message: FILE_REQUIRED });
    return undefined;
  }
  if (!ALLOWED_MIME_TYPES.has(value.mimeType)) {
    fields.push({ name, message: FILE_TYPE });
    return undefined;
  }
  if (value.content.length === 0) {
    fields.push({ name, message: FILE_EMPTY });
    return undefined;
  }
  if (value.content.length > MAX_REGISTRATION_FILE_BYTES) {
    fields.push({ name, message: FILE_TOO_BIG });
    return undefined;
  }
  return value;
}

function readTruth(parts: PartRecord, fields: FieldError[]): void {
  if (parts.truth_declared !== 'true') {
    fields.push({ name: 'truth_declared', message: TRUTH_REQUIRED });
  }
}

function optionalText(
  parts: PartRecord,
  name: (typeof OPTIONAL_TEXT_FIELDS)[number],
): string | null {
  return trimmedText(parts[name]) ?? null;
}

function requiredText(values: Record<string, string>, name: string): string {
  const value = values[name];
  if (!value) {
    throw new Error(`Campo obrigatório aceito sem valor: ${name}.`);
  }
  return value;
}

function requiredFile(
  files: Record<string, UploadedPart>,
  name: (typeof FILE_FIELDS)[number],
): UploadedPart {
  const file = files[name];
  if (!file) {
    throw new Error(`Arquivo aceito sem conteúdo: ${name}.`);
  }
  return file;
}

function trimmedText(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

function isPartRecord(value: unknown): value is PartRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isUploadedPart(value: unknown): value is UploadedPart {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  if (!('content' in value) || !Buffer.isBuffer(value.content)) {
    return false;
  }
  if (!('mimeType' in value) || typeof value.mimeType !== 'string') {
    return false;
  }
  if (!('filename' in value) || typeof value.filename !== 'string') {
    return false;
  }
  return true;
}

function isAcceptedEmail(value: string): boolean {
  const atSign = value.indexOf('@');
  if (atSign <= 0 || atSign !== value.lastIndexOf('@')) {
    return false;
  }
  const domain = value.slice(atSign + 1);
  const dot = domain.indexOf('.');
  return dot > 0 && dot < domain.length - 1;
}

function isEightDigits(value: string): boolean {
  return /^\d{8}$/.test(value);
}

function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [yearText, monthText, dayText] = value.split('-');
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function isValidCnpj(digits: string): boolean {
  if (!/^\d{14}$/.test(digits)) {
    return false;
  }
  const first = checkDigit(digits.slice(0, 12), CNPJ_FIRST_WEIGHTS);
  const second = checkDigit(digits.slice(0, 13), CNPJ_SECOND_WEIGHTS);
  return digits === `${digits.slice(0, 12)}${first}${second}`;
}

function isValidCpf(digits: string): boolean {
  if (!/^\d{11}$/.test(digits)) {
    return false;
  }
  const first = checkDigit(digits.slice(0, 9), CPF_FIRST_WEIGHTS);
  const second = checkDigit(digits.slice(0, 10), CPF_SECOND_WEIGHTS);
  return digits === `${digits.slice(0, 9)}${first}${second}`;
}

function checkDigit(base: string, weights: readonly number[]): number {
  let sum = 0;
  for (let index = 0; index < weights.length; index += 1) {
    sum += Number(base[index]) * weights[index];
  }
  const remainder = sum % 11;
  return remainder < 2 ? 0 : 11 - remainder;
}
