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

export type FileSlot = {
  file: File | null;
  savedName: string | null;
};

export type RepresentativeDraft = {
  full_name: string;
  cpf: string;
  rg: string;
  birth_date: string;
  role: string;
  photo: FileSlot;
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
  cnpj_card: FileSlot;
  company_address_proof: FileSlot;
  legal_rep_id: FileSlot;
  bank_proof: FileSlot;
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
      photo: emptyFileSlot(),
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
      cnpj_card: emptyFileSlot(),
      company_address_proof: emptyFileSlot(),
      legal_rep_id: emptyFileSlot(),
      bank_proof: emptyFileSlot(),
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
  appendFile(form, "legal_representative.photo", draft.legalRepresentative.photo.file);
  appendText(form, "bank_account.bank_name", draft.bankAccount.bank_name);
  appendText(form, "bank_account.agency", draft.bankAccount.agency);
  appendText(form, "bank_account.account_number", draft.bankAccount.account_number);
  appendText(form, "bank_account.account_type", draft.bankAccount.account_type);
  appendOptional(form, "bank_account.pix_key_type", draft.bankAccount.pix_key_type);
  appendOptional(form, "bank_account.pix_key", draft.bankAccount.pix_key);
  appendFile(form, "documents.cnpj_card", draft.documents.cnpj_card.file);
  appendFile(form, "documents.company_address_proof", draft.documents.company_address_proof.file);
  appendFile(form, "documents.legal_rep_id", draft.documents.legal_rep_id.file);
  appendFile(form, "documents.bank_proof", draft.documents.bank_proof.file);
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

function fileMessage(slot: FileSlot): string | undefined {
  if (slot.file === null) {
    if (slot.savedName !== null) {
      return undefined;
    }
    return FILE_REQUIRED;
  }
  if (!ALLOWED_MIME_TYPES.has(slot.file.type)) {
    return FILE_TYPE;
  }
  if (slot.file.size === 0) {
    return FILE_EMPTY;
  }
  if (slot.file.size > MAX_FILE_BYTES) {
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

const REGISTRATION_EDIT_KEY = "confere.registration.edit";
const registrationEditListeners = new Set<() => void>();
let registrationEditRevision = 0;

export function subscribeRegistrationEdit(onChange: () => void): () => void {
  registrationEditListeners.add(onChange);
  return () => {
    registrationEditListeners.delete(onChange);
  };
}

export function readRegistrationEditRevision(): number {
  return registrationEditRevision;
}

export type RegistrationSnapshot = {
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
    photo: {
      original_filename: string;
    };
  };
  bank_account: {
    bank_name: string;
    agency: string;
    account_number: string;
    account_type: string;
    pix_key_type: string | null;
    pix_key: string | null;
  };
  documents: Array<{
    document_type: string;
    file: {
      original_filename: string;
    };
  }>;
};

export type RegistrationEditIntent = {
  mode: "update" | "edit";
  step: FormStep;
  snapshot: RegistrationSnapshot;
};

export function storeRegistrationEdit(intent: RegistrationEditIntent): void {
  const storage = registrationEditStorage();
  if (storage === null) {
    return;
  }
  storage.setItem(REGISTRATION_EDIT_KEY, JSON.stringify(intent));
  notifyRegistrationEdit();
}

export function readRegistrationEdit(): RegistrationEditIntent | null {
  const storage = registrationEditStorage();
  if (storage === null) {
    return null;
  }
  const raw = storage.getItem(REGISTRATION_EDIT_KEY);
  if (raw === null) {
    return null;
  }
  try {
    return registrationEditFromBody(JSON.parse(raw));
  } catch (error) {
    if (error instanceof SyntaxError) {
      return null;
    }
    throw error;
  }
}

export function clearRegistrationEdit(): void {
  const storage = registrationEditStorage();
  if (storage === null) {
    return;
  }
  storage.removeItem(REGISTRATION_EDIT_KEY);
}

export function registrationDraftFromSnapshot(
  snapshot: RegistrationSnapshot,
): RegistrationDraft {
  return {
    company: {
      cnpj: snapshot.company.cnpj,
      legal_name: snapshot.company.legal_name,
      trade_name: snapshot.company.trade_name ?? "",
      opening_date: snapshot.company.opening_date,
      email: snapshot.company.email,
      phone: snapshot.company.phone,
      website: snapshot.company.website ?? "",
    },
    address: {
      postal_code: snapshot.address.postal_code,
      street: snapshot.address.street,
      neighborhood: snapshot.address.neighborhood,
      city: snapshot.address.city,
      uf: snapshot.address.uf,
      complement: snapshot.address.complement ?? "",
    },
    legalRepresentative: {
      full_name: snapshot.legal_representative.full_name,
      cpf: snapshot.legal_representative.cpf,
      rg: snapshot.legal_representative.rg,
      birth_date: snapshot.legal_representative.birth_date,
      role: snapshot.legal_representative.role,
      photo: fileSlotFromFilename(snapshot.legal_representative.photo.original_filename),
    },
    bankAccount: {
      bank_name: snapshot.bank_account.bank_name,
      agency: snapshot.bank_account.agency,
      account_number: snapshot.bank_account.account_number,
      account_type: snapshot.bank_account.account_type,
      pix_key_type: snapshot.bank_account.pix_key_type ?? "",
      pix_key: snapshot.bank_account.pix_key ?? "",
    },
    documents: {
      cnpj_card: documentFileSlot(snapshot.documents, "cnpj_card"),
      company_address_proof: documentFileSlot(snapshot.documents, "company_address_proof"),
      legal_rep_id: documentFileSlot(snapshot.documents, "legal_rep_id"),
      bank_proof: documentFileSlot(snapshot.documents, "bank_proof"),
    },
  };
}

export function registrationSnapshotFromBody(body: unknown): RegistrationSnapshot | null {
  if (!isRecord(body)) {
    return null;
  }
  const company = companySnapshot(body.company);
  const address = addressSnapshot(body.address);
  const legalRepresentative = representativeSnapshot(body.legal_representative);
  const bankAccount = bankSnapshot(body.bank_account);
  const documents = documentSnapshots(body.documents);
  if (
    company === null ||
    address === null ||
    legalRepresentative === null ||
    bankAccount === null ||
    documents === null
  ) {
    return null;
  }
  return {
    company,
    address,
    legal_representative: legalRepresentative,
    bank_account: bankAccount,
    documents,
  };
}

function registrationEditFromBody(body: unknown): RegistrationEditIntent | null {
  if (!isRecord(body)) {
    return null;
  }
  if (body.mode !== "update" && body.mode !== "edit") {
    return null;
  }
  if (!isFormStep(body.step)) {
    return null;
  }
  const snapshot = registrationSnapshotFromBody(body.snapshot);
  if (snapshot === null) {
    return null;
  }
  return {
    mode: body.mode,
    step: body.mode === "update" ? 1 : body.step,
    snapshot,
  };
}

function companySnapshot(value: unknown): RegistrationSnapshot["company"] | null {
  if (!isRecord(value)) {
    return null;
  }
  const cnpj = requiredText(value, "cnpj");
  const legalName = requiredText(value, "legal_name");
  const openingDate = requiredText(value, "opening_date");
  const email = requiredText(value, "email");
  const phone = requiredText(value, "phone");
  if (
    cnpj === null ||
    legalName === null ||
    openingDate === null ||
    email === null ||
    phone === null
  ) {
    return null;
  }
  return {
    cnpj,
    legal_name: legalName,
    trade_name: optionalText(value, "trade_name"),
    opening_date: openingDate,
    email,
    phone,
    website: optionalText(value, "website"),
  };
}

function addressSnapshot(value: unknown): RegistrationSnapshot["address"] | null {
  if (!isRecord(value)) {
    return null;
  }
  const postalCode = requiredText(value, "postal_code");
  const street = requiredText(value, "street");
  const neighborhood = requiredText(value, "neighborhood");
  const city = requiredText(value, "city");
  const uf = requiredText(value, "uf");
  if (
    postalCode === null ||
    street === null ||
    neighborhood === null ||
    city === null ||
    uf === null
  ) {
    return null;
  }
  return {
    postal_code: postalCode,
    street,
    neighborhood,
    city,
    uf,
    complement: optionalText(value, "complement"),
  };
}

function representativeSnapshot(
  value: unknown,
): RegistrationSnapshot["legal_representative"] | null {
  if (!isRecord(value)) {
    return null;
  }
  const fullName = requiredText(value, "full_name");
  const cpf = requiredText(value, "cpf");
  const rg = requiredText(value, "rg");
  const birthDate = requiredText(value, "birth_date");
  const role = requiredText(value, "role");
  const photoName = filenameOf(value.photo);
  if (
    fullName === null ||
    cpf === null ||
    rg === null ||
    birthDate === null ||
    role === null ||
    photoName === null
  ) {
    return null;
  }
  return {
    full_name: fullName,
    cpf,
    rg,
    birth_date: birthDate,
    role,
    photo: { original_filename: photoName },
  };
}

function bankSnapshot(value: unknown): RegistrationSnapshot["bank_account"] | null {
  if (!isRecord(value)) {
    return null;
  }
  const bankName = requiredText(value, "bank_name");
  const agency = requiredText(value, "agency");
  const accountNumber = requiredText(value, "account_number");
  const accountType = requiredText(value, "account_type");
  if (
    bankName === null ||
    agency === null ||
    accountNumber === null ||
    accountType === null
  ) {
    return null;
  }
  return {
    bank_name: bankName,
    agency,
    account_number: accountNumber,
    account_type: accountType,
    pix_key_type: optionalText(value, "pix_key_type"),
    pix_key: optionalText(value, "pix_key"),
  };
}

function documentSnapshots(value: unknown): RegistrationSnapshot["documents"] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const documents: RegistrationSnapshot["documents"] = [];
  for (const item of value) {
    if (!isRecord(item)) {
      return null;
    }
    const documentType = requiredText(item, "document_type");
    const originalFilename = filenameOf(item.file);
    if (documentType === null || originalFilename === null) {
      return null;
    }
    documents.push({
      document_type: documentType,
      file: { original_filename: originalFilename },
    });
  }
  return documents;
}

function requiredText(record: Record<string, unknown>, key: string): string | null {
  const value = record[key];
  if (typeof value !== "string") {
    return null;
  }
  return value;
}

function optionalText(record: Record<string, unknown>, key: string): string | null {
  const value = record[key];
  if (typeof value !== "string") {
    return null;
  }
  return value;
}

function filenameOf(value: unknown): string | null {
  if (!isRecord(value) || typeof value.original_filename !== "string") {
    return null;
  }
  const filename = value.original_filename.trim();
  if (filename === "") {
    return null;
  }
  return filename;
}

function isFormStep(value: unknown): value is FormStep {
  return value === 1 || value === 2 || value === 3 || value === 4 || value === 5;
}

function documentFileSlot(
  documents: RegistrationSnapshot["documents"],
  documentType: string,
): FileSlot {
  const match = documents.find((document) => document.document_type === documentType);
  if (match === undefined) {
    return emptyFileSlot();
  }
  return fileSlotFromFilename(match.file.original_filename);
}

function fileSlotFromFilename(originalFilename: string): FileSlot {
  const filename = originalFilename.trim();
  if (filename === "") {
    return emptyFileSlot();
  }
  return { file: null, savedName: filename };
}

function emptyFileSlot(): FileSlot {
  return { file: null, savedName: null };
}

function notifyRegistrationEdit(): void {
  registrationEditRevision += 1;
  for (const listener of registrationEditListeners) {
    listener();
  }
}

function registrationEditStorage(): Storage | null {
  if (typeof window === "undefined") {
    return null;
  }
  return window.sessionStorage;
}
