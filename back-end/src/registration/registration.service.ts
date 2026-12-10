import { Injectable } from '@nestjs/common';
import type { SavedFile } from './file-store.js';
import { FileStore } from './file-store.js';
import {
  CnpjConflictException,
  CpfConflictException,
  IdentifierConflictException,
  PersistFailedException,
  RegistrationExistsException,
  ResourceNotFoundException,
} from '../http/contract-exception.filter.js';
import type { RegistrationInput, UploadedPart } from './registration.schema.js';
import {
  RegistrationRepository,
  type EmailSendsView,
  type RegistrationDraft,
  type RegistrationView,
} from './registration.repository.js';
import { RegistrationWriter } from './registration.writer.js';

const REGISTRATION_NOT_FOUND = 'Cadastro não encontrado.';
const FILE_NOT_FOUND = 'Arquivo não encontrado.';
const CNPJ_UNIQUE = 'company_profiles_cnpj_key';
const CPF_UNIQUE = 'legal_representatives_cpf_key';
const USER_UNIQUE = 'registrations_user_id_key';

export type OwnedFileDownload = {
  content: Buffer;
  mimeType: string;
  originalFilename: string;
  sizeBytes: number;
};

@Injectable()
export class RegistrationService {
  constructor(
    private readonly registrations: RegistrationRepository,
    private readonly files: FileStore,
    private readonly writer: RegistrationWriter,
  ) {}

  async readOwn(userId: string): Promise<RegistrationView> {
    const registration = await this.registrations.findOwn(userId);
    if (!registration) {
      throw new ResourceNotFoundException(REGISTRATION_NOT_FOUND);
    }
    return registration;
  }

  async listOwnEmailSends(userId: string): Promise<EmailSendsView> {
    const emailSends = await this.registrations.findOwnEmailSends(userId);
    if (!emailSends) {
      throw new ResourceNotFoundException(REGISTRATION_NOT_FOUND);
    }
    return emailSends;
  }

  async readOwnFile(
    userId: string,
    fileId: string,
  ): Promise<OwnedFileDownload> {
    const owned = await this.registrations.findOwnFile(userId, fileId);
    if (!owned) {
      throw new ResourceNotFoundException(FILE_NOT_FOUND);
    }
    try {
      const content = await this.files.read(owned.storageKey);
      return {
        content,
        mimeType: owned.mimeType,
        originalFilename: owned.originalFilename,
        sizeBytes: owned.sizeBytes,
      };
    } catch {
      throw new ResourceNotFoundException(FILE_NOT_FOUND);
    }
  }

  async create(
    userId: string,
    input: RegistrationInput,
  ): Promise<RegistrationView> {
    await this.rejectTakenIdentifiers(input);
    let saved: SavedFile[] = [];
    try {
      saved = await this.files.saveAll(binaryParts(input));
      return await this.registrations.inTransaction((client) =>
        this.writer.write(client, draftFrom(userId, input, saved)),
      );
    } catch (error) {
      await this.files.discard(saved);
      throw persistError(error);
    }
  }

  private async rejectTakenIdentifiers(
    input: RegistrationInput,
  ): Promise<void> {
    const taken = await this.registrations.findTakenIdentifiers(
      input.company.cnpj,
      input.legal_representative.cpf,
    );
    if (taken.cnpj && taken.cpf) {
      throw new IdentifierConflictException();
    }
    if (taken.cnpj) {
      throw new CnpjConflictException();
    }
    if (taken.cpf) {
      throw new CpfConflictException();
    }
  }
}

function binaryParts(input: RegistrationInput): UploadedPart[] {
  return [
    input.legal_representative.photo,
    input.documents.cnpj_card,
    input.documents.company_address_proof,
    input.documents.legal_rep_id,
    input.documents.bank_proof,
  ];
}

function draftFrom(
  userId: string,
  input: RegistrationInput,
  saved: readonly SavedFile[],
): RegistrationDraft {
  const [photo, cnpjCard, addressProof, legalRepId, bankProof] = saved;
  if (
    !photo ||
    !cnpjCard ||
    !addressProof ||
    !legalRepId ||
    !bankProof ||
    saved.length !== 5
  ) {
    throw new Error(
      'A gravação recebeu um número de arquivos diferente de cinco.',
    );
  }
  return {
    userId,
    recordedAt: new Date(),
    company: input.company,
    address: input.address,
    legal_representative: {
      full_name: input.legal_representative.full_name,
      cpf: input.legal_representative.cpf,
      rg: input.legal_representative.rg,
      birth_date: input.legal_representative.birth_date,
      role: input.legal_representative.role,
      photo,
    },
    bank_account: input.bank_account,
    documents: {
      cnpj_card: cnpjCard,
      company_address_proof: addressProof,
      legal_rep_id: legalRepId,
      bank_proof: bankProof,
    },
  };
}

function persistError(error: unknown): Error {
  if (
    error instanceof CnpjConflictException ||
    error instanceof CpfConflictException ||
    error instanceof IdentifierConflictException ||
    error instanceof RegistrationExistsException ||
    error instanceof PersistFailedException
  ) {
    return error;
  }
  const constraint = uniqueConstraint(error);
  if (constraint === CNPJ_UNIQUE) {
    return new CnpjConflictException();
  }
  if (constraint === CPF_UNIQUE) {
    return new CpfConflictException();
  }
  if (constraint === USER_UNIQUE) {
    return new RegistrationExistsException();
  }
  return new PersistFailedException();
}

function uniqueConstraint(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }
  if (!('code' in error) || error.code !== '23505') {
    return undefined;
  }
  if (!('constraint' in error) || typeof error.constraint !== 'string') {
    return undefined;
  }
  return error.constraint;
}
