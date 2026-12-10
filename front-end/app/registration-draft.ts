const REQUIRED_FIELD = "Campo obrigatório.";
const INVALID_EMAIL = "E-mail inválido.";
const INVALID_CNPJ = "CNPJ inválido.";
const INVALID_CPF = "CPF inválido.";
const INVALID_POSTAL_CODE = "CEP inválido.";
const INVALID_DATE = "Data inválida.";
const INVALID_UF = "UF inválida.";
const INVALID_VALUE = "Valor inválido.";
const PIX_PAIR = "Informe o tipo e a chave PIX, ou omita os dois.";
const FILE_REQUIRED = "Arquivo obrigatório.";
const FILE_TYPE = "O arquivo deve ser PDF, JPG ou PNG.";
const FILE_TOO_BIG = "O arquivo excede 10 MB.";
const FILE_EMPTY = "Arquivo vazio.";

const MAX_FILE_BYTES = 10_485_760;
const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
]);
const PIX_KEY_TYPES = new Set(["cpf", "cnpj", "email", "phone", "random"]);
const CNPJ_FIRST_WEIGHTS = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const CNPJ_SECOND_WEIGHTS = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const CPF_FIRST_WEIGHTS = [10, 9, 8, 7, 6, 5, 4, 3, 2];
const CPF_SECOND_WEIGHTS = [11, 10, 9, 8, 7, 6, 5, 4, 3, 2];

export const WIZARD_STEP_TITLES = {
  1: "Dados da empresa",
  2: "Endereço da empresa",
  3: "Representante legal",
  4: "Dados bancários",
  5: "Documentos obrigatórios",
  6: "Revisão e envio",
} as const;

export type WizardStep = keyof typeof WIZARD_STEP_TITLES;
export type FormStep = Exclude<WizardStep, 6>;

export type FieldErrors = Record<string, string>;

export type CompanyDraft = {
  cnpj: string;
  legal_name: string;
  trade_name: string;
  opening_date: string;
  email: string;
  phone: string;
  website: string;
};

export type AddressDraft = {
  postal_code: string;
  street: string;
  neighborhood: string;
  city: string;
  uf: string;
  complement: string;
};

export type RepresentativeDraft = {
  full_name: string;
  cpf: string;
  rg: string;
  birth_date: string;
  role: string;
  photo: File | null;
};

export type BankDraft = {
  bank_name: string;
  agency: string;
  account_number: string;
  account_type: string;
  pix_key_type: string;
  pix_key: string;
};

export type DocumentsDraft = {
  cnpj_card: File | null;
  company_address_proof: File | null;
  legal_rep_id: File | null;
  bank_proof: File | null;
};

export type RegistrationDraft = {
  company: CompanyDraft;
  address: AddressDraft;
  legalRepresentative: RepresentativeDraft;
  bankAccount: BankDraft;
  documents: DocumentsDraft;
};

export type PostalAddress = {
  street: string;
  neighborhood: string;
  city: string;
  uf: string;
};

export type PostalLookup =
  | { status: "ready"; digits: string }
  | { status: "skip" };

export type ParsedPostalAddress =
  | { found: true; address: PostalAddress }
  | { found: false };

export type WizardValidation =
  | { valid: true }
  | { valid: false; step: FormStep; errors: FieldErrors };

const NEXT_STEP: Record<FormStep, WizardStep> = {
  1: 2,
  2: 3,
  3: 4,
  4: 5,
  5: 6,
};

const PREVIOUS_STEP: Record<Exclude<WizardStep, 1>, WizardStep> = {
  2: 1,
  3: 2,
  4: 3,
  5: 4,
  6: 5,
};

export function nextWizardStep(step: FormStep): WizardStep {
  return NEXT_STEP[step];
}

export function previousWizardStep(step: Exclude<WizardStep, 1>): WizardStep {
  return PREVIOUS_STEP[step];
}

export function emptyRegistrationDraft(): RegistrationDraft {
  return {
    company: {
      cnpj: "",
      legal_name: "",
      trade_name: "",
      opening_date: "",
      email: "",
      phone: "",
      website: "",
    },
    address: {
      postal_code: "",
      street: "",
      neighborhood: "",
      city: "",
      uf: "",
      complement: "",
    },
    legalRepresentative: {
      full_name: "",
      cpf: "",
      rg: "",
      birth_date: "",
      role: "",
      photo: null,
    },
    bankAccount: {
      bank_name: "",
      agency: "",
      account_number: "",
      account_type: "",
      pix_key_type: "",
      pix_key: "",
    },
    documents: {
      cnpj_card: null,
      company_address_proof: null,
      legal_rep_id: null,
      bank_proof: null,
    },
  };
}

export function validateWizardStep(
  step: FormStep,
  draft: RegistrationDraft,
): FieldErrors {
  if (step === 1) {
    return validateCompany(draft.company);
  }
  if (step === 2) {
    return validateAddress(draft.address);
  }
  if (step === 3) {
    return validateRepresentative(draft.legalRepresentative);
  }
  if (step === 4) {
    return validateBank(draft.bankAccount);
  }
  return validateDocuments(draft.documents);
}

export function validateRegistrationDraft(
  draft: RegistrationDraft,
): WizardValidation {
  const steps: FormStep[] = [1, 2, 3, 4, 5];
  for (const step of steps) {
    const errors = validateWizardStep(step, draft);
    if (hasFieldErrors(errors)) {
      return { valid: false, step, errors };
    }
  }
  return { valid: true };
}

export function hasFieldErrors(errors: FieldErrors): boolean {
  return Object.keys(errors).length > 0;
}

export function postalLookupDigits(value: string): PostalLookup {
  const digits = value.trim().replace(/[.\-/]/g, "");
  if (!/^\d{8}$/.test(digits)) {
    return { status: "skip" };
  }
  return { status: "ready", digits };
}

export function postalAddressFromBody(body: unknown): ParsedPostalAddress {
  if (!isRecord(body)) {
    return { found: false };
  }
  const street = body.street;
  const neighborhood = body.neighborhood;
  const city = body.city;
  const uf = body.uf;
  if (
    typeof street !== "string" ||
    typeof neighborhood !== "string" ||
    typeof city !== "string" ||
    typeof uf !== "string"
  ) {
    return { found: false };
  }
  return {
    found: true,
    address: { street, neighborhood, city, uf },
  };
}

export function registrationFormData(draft: RegistrationDraft): FormData {
  const form = new FormData();
  appendText(form, "company.cnpj", draft.company.cnpj);
  appendText(form, "company.legal_name", draft.company.legal_name);
  appendOptional(form, "company.trade_name", draft.company.trade_name);
  appendText(form, "company.opening_date", draft.company.opening_date);
  appendText(form, "company.email", draft.company.email);
  appendText(form, "company.phone", draft.company.phone);
  appendOptional(form, "company.website", draft.company.website);
  appendText(form, "address.postal_code", draft.address.postal_code);
  appendText(form, "address.street", draft.address.street);
  appendText(form, "address.neighborhood", draft.address.neighborhood);
  appendText(form, "address.city", draft.address.city);
  appendText(form, "address.uf", draft.address.uf);
  appendOptional(form, "address.complement", draft.address.complement);
  appendText(form, "legal_representative.full_name", draft.legalRepresentative.full_name);
  appendText(form, "legal_representative.cpf", draft.legalRepresentative.cpf);
  appendText(form, "legal_representative.rg", draft.legalRepresentative.rg);
  appendText(form, "legal_representative.birth_date", draft.legalRepresentative.birth_date);
  appendText(form, "legal_representative.role", draft.legalRepresentative.role);
  appendFile(form, "legal_representative.photo", draft.legalRepresentative.photo);
  appendText(form, "bank_account.bank_name", draft.bankAccount.bank_name);
  appendText(form, "bank_account.agency", draft.bankAccount.agency);
  appendText(form, "bank_account.account_number", draft.bankAccount.account_number);
  appendText(form, "bank_account.account_type", draft.bankAccount.account_type);
  appendOptional(form, "bank_account.pix_key_type", draft.bankAccount.pix_key_type);
  appendOptional(form, "bank_account.pix_key", draft.bankAccount.pix_key);
  appendFile(form, "documents.cnpj_card", draft.documents.cnpj_card);
  appendFile(form, "documents.company_address_proof", draft.documents.company_address_proof);
  appendFile(form, "documents.legal_rep_id", draft.documents.legal_rep_id);
  appendFile(form, "documents.bank_proof", draft.documents.bank_proof);
  form.append("truth_declared", "true");
  return form;
}

export function messageFromErrorBody(body: unknown): string {
  if (!isRecord(body)) {
    return "";
  }
  const error = body.error;
  if (!isRecord(error) || typeof error.message !== "string") {
    return "";
  }
  return error.message;
}

function validateCompany(company: CompanyDraft): FieldErrors {
  const errors: FieldErrors = {};
  assign(errors, "company.cnpj", cnpjMessage(company.cnpj));
  assign(errors, "company.legal_name", requiredMessage(company.legal_name));
  assign(errors, "company.opening_date", dateMessage(company.opening_date));
  assign(errors, "company.email", emailMessage(company.email));
  assign(errors, "company.phone", requiredMessage(company.phone));
  return errors;
}

function validateAddress(address: AddressDraft): FieldErrors {
  const errors: FieldErrors = {};
  assign(errors, "address.postal_code", postalCodeMessage(address.postal_code));
  assign(errors, "address.street", requiredMessage(address.street));
  assign(errors, "address.neighborhood", requiredMessage(address.neighborhood));
  assign(errors, "address.city", requiredMessage(address.city));
  assign(errors, "address.uf", ufMessage(address.uf));
  return errors;
}

function validateRepresentative(representative: RepresentativeDraft): FieldErrors {
  const errors: FieldErrors = {};
  assign(errors, "legal_representative.full_name", requiredMessage(representative.full_name));
  assign(errors, "legal_representative.cpf", cpfMessage(representative.cpf));
  assign(errors, "legal_representative.rg", requiredMessage(representative.rg));
  assign(errors, "legal_representative.birth_date", dateMessage(representative.birth_date));
  assign(errors, "legal_representative.role", requiredMessage(representative.role));
  assign(errors, "legal_representative.photo", fileMessage(representative.photo));
  return errors;
}

function validateBank(bank: BankDraft): FieldErrors {
  const errors: FieldErrors = {};
  assign(errors, "bank_account.bank_name", requiredMessage(bank.bank_name));
  assign(errors, "bank_account.agency", requiredMessage(bank.agency));
  assign(errors, "bank_account.account_number", requiredMessage(bank.account_number));
  assign(errors, "bank_account.account_type", accountTypeMessage(bank.account_type));
  assignPix(errors, bank);
  return errors;
}

function validateDocuments(documents: DocumentsDraft): FieldErrors {
  const errors: FieldErrors = {};
  assign(errors, "documents.cnpj_card", fileMessage(documents.cnpj_card));
  assign(errors, "documents.company_address_proof", fileMessage(documents.company_address_proof));
  assign(errors, "documents.legal_rep_id", fileMessage(documents.legal_rep_id));
  assign(errors, "documents.bank_proof", fileMessage(documents.bank_proof));
  return errors;
}

function assignPix(errors: FieldErrors, bank: BankDraft): void {
  const pixKeyType = bank.pix_key_type.trim();
  const pixKey = bank.pix_key.trim();
  if (pixKeyType === "" && pixKey === "") {
    return;
  }
  if (pixKeyType === "" || pixKey === "") {
    const name = pixKeyType === "" ? "bank_account.pix_key_type" : "bank_account.pix_key";
    errors[name] = PIX_PAIR;
    return;
  }
  if (!PIX_KEY_TYPES.has(pixKeyType)) {
    errors["bank_account.pix_key_type"] = INVALID_VALUE;
  }
}

function assign(errors: FieldErrors, name: string, message: string | undefined): void {
  if (message !== undefined) {
    errors[name] = message;
  }
}

function requiredMessage(value: string): string | undefined {
  if (value.trim() === "") {
    return REQUIRED_FIELD;
  }
  return undefined;
}

function cnpjMessage(value: string): string | undefined {
  return digitsMessage(value, 14, INVALID_CNPJ, isValidCnpj);
}

function cpfMessage(value: string): string | undefined {
  return digitsMessage(value, 11, INVALID_CPF, isValidCpf);
}

function postalCodeMessage(value: string): string | undefined {
  return digitsMessage(value, 8, INVALID_POSTAL_CODE, isEightDigits);
}

function digitsMessage(
  value: string,
  length: number,
  invalidMessage: string,
  accept: (digits: string) => boolean,
): string | undefined {
  const trimmed = value.trim();
  if (trimmed === "") {
    return REQUIRED_FIELD;
  }
  const digits = trimmed.replace(/[.\-/]/g, "");
  if (digits.length !== length || !accept(digits)) {
    return invalidMessage;
  }
  return undefined;
}

function emailMessage(value: string): string | undefined {
  const trimmed = value.trim();
  if (trimmed === "") {
    return REQUIRED_FIELD;
  }
  if (!isAcceptedEmail(trimmed)) {
    return INVALID_EMAIL;
  }
  return undefined;
}

function dateMessage(value: string): string | undefined {
  const trimmed = value.trim();
  if (trimmed === "") {
    return REQUIRED_FIELD;
  }
  if (!isCalendarDate(trimmed)) {
    return INVALID_DATE;
  }
  return undefined;
}

function ufMessage(value: string): string | undefined {
  const trimmed = value.trim();
  if (trimmed === "") {
    return REQUIRED_FIELD;
  }
  if (!/^[A-Za-z]{2}$/.test(trimmed)) {
    return INVALID_UF;
  }
  return undefined;
}

function accountTypeMessage(value: string): string | undefined {
  const trimmed = value.trim();
  if (trimmed === "") {
    return REQUIRED_FIELD;
  }
  if (trimmed !== "checking" && trimmed !== "savings") {
    return INVALID_VALUE;
  }
  return undefined;
}

function fileMessage(file: File | null): string | undefined {
  if (file === null) {
    return FILE_REQUIRED;
  }
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    return FILE_TYPE;
  }
  if (file.size === 0) {
    return FILE_EMPTY;
  }
  if (file.size > MAX_FILE_BYTES) {
    return FILE_TOO_BIG;
  }
  return undefined;
}

function appendText(form: FormData, name: string, value: string): void {
  form.append(name, value);
}

function appendOptional(form: FormData, name: string, value: string): void {
  if (value.trim() !== "") {
    form.append(name, value);
  }
}

function appendFile(form: FormData, name: string, file: File | null): void {
  if (file !== null) {
    form.append(name, file, file.name);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isAcceptedEmail(value: string): boolean {
  const atSign = value.indexOf("@");
  if (atSign <= 0 || atSign !== value.lastIndexOf("@")) {
    return false;
  }
  const domain = value.slice(atSign + 1);
  const dot = domain.indexOf(".");
  return dot > 0 && dot < domain.length - 1;
}

function isEightDigits(value: string): boolean {
  return /^\d{8}$/.test(value);
}

function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [yearText, monthText, dayText] = value.split("-");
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
