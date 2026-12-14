import { Injectable } from '@nestjs/common';
import type { SavedFile } from './file-store.js';
import { FileStore } from './file-store.js';
import {
  CnpjConflictException,
  CpfConflictException,
  EmailSendFailedException,
  IdentifierConflictException,
  PersistFailedException,
  RegistrationExistsException,
  ResourceNotFoundException,
} from '../http/contract-exception.filter.js';
import type {
  RegistrationInput,
  RegistrationUpdateInput,
  UploadedPart,
} from './registration.schema.js';
import {
  RegistrationEmailSender,
  type RegistrationEmailAttachment,
} from './registration.email-sender.js';
import {
  RegistrationRepository,
  type EmailSendView,
  type EmailSendsView,
  type RegistrationDraft,
  type RegistrationUpdateDraft,
  type RegistrationUpdateResult,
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

type FileSlot =
  | 'legal_representative.photo'
  | 'documents.cnpj_card'
  | 'documents.company_address_proof'
  | 'documents.legal_rep_id'
  | 'documents.bank_proof';

@Injectable()
export class RegistrationService {
  constructor(
    private readonly registrations: RegistrationRepository,
    private readonly files: FileStore,
    private readonly writer: RegistrationWriter,
    private readonly sender: RegistrationEmailSender,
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

  async sendOwn(userId: string): Promise<EmailSendView> {
    const registration = await this.registrations.findOwn(userId);
    if (!registration) {
      throw new ResourceNotFoundException(REGISTRATION_NOT_FOUND);
    }
    const attachments = await this.loadEmailAttachments(userId, registration);
    const recipient = await this.completedRecipient(registration, attachments);
    return this.registrations.insertEmailSend(
      registration.id,
      new Date(),
      recipient,
    );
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

  async updateOwn(
    userId: string,
    input: RegistrationUpdateInput,
  ): Promise<RegistrationView> {
    const current = await this.registrations.findOwn(userId);
    if (!current) {
      throw new ResourceNotFoundException(REGISTRATION_NOT_FOUND);
    }
    await this.rejectTakenIdentifiers(input, current.id);
    const slots = presentFileSlots(input);
    let saved: SavedFile[] = [];
    let result: RegistrationUpdateResult;
    try {
      saved =
        slots.length > 0
          ? await this.files.saveAll(slots.map((slot) => slot.part))
          : [];
      result = await this.registrations.inTransaction((client) =>
        this.writer.update(
          client,
          updateDraftFrom(userId, input, slots, saved),
        ),
      );
    } catch (error) {
      await this.files.discard(saved);
      throw persistError(error);
    }
    await this.files.discard(result.obsoleteFiles);
    return result.view;
  }

  private async loadEmailAttachments(
    userId: string,
    registration: RegistrationView,
  ): Promise<RegistrationEmailAttachment[]> {
    const fileIds = [
      registration.legal_representative.photo.id,
      ...registration.documents.map((document) => document.file.id),
    ];
    const attachments: RegistrationEmailAttachment[] = [];
    for (const fileId of fileIds) {
      const download = await this.readOwnFile(userId, fileId);
      attachments.push({
        filename: download.originalFilename,
        contentType: download.mimeType,
        content: download.content,
      });
    }
    return attachments;
  }

  private async completedRecipient(
    registration: RegistrationView,
    attachments: readonly RegistrationEmailAttachment[],
  ): Promise<string> {
    try {
      return await this.sender.send(registration, attachments);
    } catch {
      throw new EmailSendFailedException();
    }
  }

  private async rejectTakenIdentifiers(
    input: RegistrationInput | RegistrationUpdateInput,
    excludeRegistrationId?: string,
  ): Promise<void> {
    const taken = await this.registrations.findTakenIdentifiers(
      input.company.cnpj,
      input.legal_representative.cpf,
      excludeRegistrationId,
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

function presentFileSlots(
  input: RegistrationUpdateInput,
): Array<{ slot: FileSlot; part: UploadedPart }> {
  const slots: Array<{ slot: FileSlot; part: UploadedPart }> = [];
  if (input.legal_representative.photo) {
    slots.push({
      slot: 'legal_representative.photo',
      part: input.legal_representative.photo,
    });
  }
  if (input.documents.cnpj_card) {
    slots.push({
      slot: 'documents.cnpj_card',
      part: input.documents.cnpj_card,
    });
  }
  if (input.documents.company_address_proof) {
    slots.push({
      slot: 'documents.company_address_proof',
      part: input.documents.company_address_proof,
    });
  }
  if (input.documents.legal_rep_id) {
    slots.push({
      slot: 'documents.legal_rep_id',
      part: input.documents.legal_rep_id,
    });
  }
  if (input.documents.bank_proof) {
    slots.push({
      slot: 'documents.bank_proof',
      part: input.documents.bank_proof,
    });
  }
  return slots;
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

function updateDraftFrom(
  userId: string,
  input: RegistrationUpdateInput,
  slots: readonly { slot: FileSlot; part: UploadedPart }[],
  saved: readonly SavedFile[],
): RegistrationUpdateDraft {
  if (slots.length !== saved.length) {
    throw new Error(
      'A atualização recebeu um número de arquivos diferente dos slots.',
    );
  }
  const bySlot = new Map<FileSlot, SavedFile>();
  for (const [index, entry] of slots.entries()) {
    const file = saved[index];
    if (!file) {
      throw new Error('A atualização não recebeu o arquivo do slot.');
    }
    bySlot.set(entry.slot, file);
  }
  const photo = bySlot.get('legal_representative.photo');
  const cnpjCard = bySlot.get('documents.cnpj_card');
  const addressProof = bySlot.get('documents.company_address_proof');
  const legalRepId = bySlot.get('documents.legal_rep_id');
  const bankProof = bySlot.get('documents.bank_proof');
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
      ...(photo ? { photo } : {}),
    },
    bank_account: input.bank_account,
    documents: {
      ...(cnpjCard ? { cnpj_card: cnpjCard } : {}),
      ...(addressProof ? { company_address_proof: addressProof } : {}),
      ...(legalRepId ? { legal_rep_id: legalRepId } : {}),
      ...(bankProof ? { bank_proof: bankProof } : {}),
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
