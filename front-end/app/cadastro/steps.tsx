"use client";

import type { ReactNode } from "react";
import { FileField, TextField } from "./fields";
import type {
  AddressDraft,
  BankDraft,
  CompanyDraft,
  DocumentsDraft,
  FieldErrors,
  FileSlot,
  FormStep,
  RegistrationDraft,
  RepresentativeDraft,
} from "../registration-draft";

const DOCUMENT_FIELDS = [
  {
    name: "documents.cnpj_card",
    label: "Cartão CNPJ",
    key: "cnpj_card",
  },
  {
    name: "documents.company_address_proof",
    label: "Comprovante de endereço da empresa",
    key: "company_address_proof",
  },
  {
    name: "documents.legal_rep_id",
    label: "Documento de identidade do representante legal",
    key: "legal_rep_id",
  },
  {
    name: "documents.bank_proof",
    label: "Comprovante bancário",
    key: "bank_proof",
  },
] as const;

export function CompanyStep({
  company,
  errors,
  onChange,
}: {
  company: CompanyDraft;
  errors: FieldErrors;
  onChange: (company: CompanyDraft) => void;
}) {
  function change(partial: Partial<CompanyDraft>) {
    onChange({ ...company, ...partial });
  }

  return (
    <div className="flex flex-col gap-4">
      <TextField
        name="company.cnpj"
        label="CNPJ"
        value={company.cnpj}
        error={errors["company.cnpj"]}
        onChange={(cnpj) => change({ cnpj })}
      />
      <TextField
        name="company.legal_name"
        label="Razão social"
        value={company.legal_name}
        error={errors["company.legal_name"]}
        onChange={(legal_name) => change({ legal_name })}
      />
      <TextField
        name="company.trade_name"
        label="Nome fantasia"
        value={company.trade_name}
        onChange={(trade_name) => change({ trade_name })}
      />
      <TextField
        name="company.opening_date"
        label="Data de abertura"
        placeholder="YYYY-MM-DD"
        value={company.opening_date}
        error={errors["company.opening_date"]}
        onChange={(opening_date) => change({ opening_date })}
      />
      <TextField
        name="company.email"
        label="E-mail"
        value={company.email}
        error={errors["company.email"]}
        onChange={(email) => change({ email })}
      />
      <TextField
        name="company.phone"
        label="Telefone"
        value={company.phone}
        error={errors["company.phone"]}
        onChange={(phone) => change({ phone })}
      />
      <TextField
        name="company.website"
        label="Site"
        value={company.website}
        onChange={(website) => change({ website })}
      />
    </div>
  );
}

export function AddressStep({
  address,
  errors,
  postalNotice,
  onChange,
}: {
  address: AddressDraft;
  errors: FieldErrors;
  postalNotice: string;
  onChange: (address: AddressDraft) => void;
}) {
  function change(partial: Partial<AddressDraft>) {
    onChange({ ...address, ...partial });
  }

  return (
    <div className="flex flex-col gap-4">
      <TextField
        name="address.postal_code"
        label="CEP"
        value={address.postal_code}
        error={errors["address.postal_code"]}
        onChange={(postal_code) => change({ postal_code })}
      />
      {postalNotice !== "" ? (
        <p className="text-alert text-text" role="alert">
          {postalNotice}
        </p>
      ) : null}
      <TextField
        name="address.street"
        label="Logradouro"
        value={address.street}
        error={errors["address.street"]}
        onChange={(street) => change({ street })}
      />
      <TextField
        name="address.neighborhood"
        label="Bairro"
        value={address.neighborhood}
        error={errors["address.neighborhood"]}
        onChange={(neighborhood) => change({ neighborhood })}
      />
      <TextField
        name="address.city"
        label="Cidade"
        value={address.city}
        error={errors["address.city"]}
        onChange={(city) => change({ city })}
      />
      <TextField
        name="address.uf"
        label="UF"
        value={address.uf}
        error={errors["address.uf"]}
        onChange={(uf) => change({ uf })}
      />
      <TextField
        name="address.complement"
        label="Complemento"
        value={address.complement}
        onChange={(complement) => change({ complement })}
      />
    </div>
  );
}

export function RepresentativeStep({
  representative,
  errors,
  onChange,
}: {
  representative: RepresentativeDraft;
  errors: FieldErrors;
  onChange: (representative: RepresentativeDraft) => void;
}) {
  function change(partial: Partial<RepresentativeDraft>) {
    onChange({ ...representative, ...partial });
  }

  return (
    <div className="flex flex-col gap-4">
      <TextField
        name="legal_representative.full_name"
        label="Nome completo"
        value={representative.full_name}
        error={errors["legal_representative.full_name"]}
        onChange={(full_name) => change({ full_name })}
      />
      <TextField
        name="legal_representative.cpf"
        label="CPF"
        value={representative.cpf}
        error={errors["legal_representative.cpf"]}
        onChange={(cpf) => change({ cpf })}
      />
      <TextField
        name="legal_representative.rg"
        label="RG"
        value={representative.rg}
        error={errors["legal_representative.rg"]}
        onChange={(rg) => change({ rg })}
      />
      <TextField
        name="legal_representative.birth_date"
        label="Data de nascimento"
        placeholder="YYYY-MM-DD"
        value={representative.birth_date}
        error={errors["legal_representative.birth_date"]}
        onChange={(birth_date) => change({ birth_date })}
      />
      <TextField
        name="legal_representative.role"
        label="Cargo"
        value={representative.role}
        error={errors["legal_representative.role"]}
        onChange={(role) => change({ role })}
      />
      <FileField
        name="legal_representative.photo"
        label="Foto"
        file={representative.photo.file}
        savedName={representative.photo.savedName}
        error={errors["legal_representative.photo"]}
        onSelect={(file) =>
          change({ photo: { file, savedName: representative.photo.savedName } })
        }
      />
    </div>
  );
}

export function BankStep({
  bank,
  errors,
  onChange,
}: {
  bank: BankDraft;
  errors: FieldErrors;
  onChange: (bank: BankDraft) => void;
}) {
  function change(partial: Partial<BankDraft>) {
    onChange({ ...bank, ...partial });
  }

  return (
    <div className="flex flex-col gap-4">
      <TextField
        name="bank_account.bank_name"
        label="Banco"
        value={bank.bank_name}
        error={errors["bank_account.bank_name"]}
        onChange={(bank_name) => change({ bank_name })}
      />
      <TextField
        name="bank_account.agency"
        label="Agência"
        value={bank.agency}
        error={errors["bank_account.agency"]}
        onChange={(agency) => change({ agency })}
      />
      <TextField
        name="bank_account.account_number"
        label="Conta com dígito"
        value={bank.account_number}
        error={errors["bank_account.account_number"]}
        onChange={(account_number) => change({ account_number })}
      />
      <TextField
        name="bank_account.account_type"
        label="Tipo de conta"
        value={bank.account_type}
        error={errors["bank_account.account_type"]}
        onChange={(account_type) => change({ account_type })}
      />
      <TextField
        name="bank_account.pix_key_type"
        label="Tipo de chave PIX"
        value={bank.pix_key_type}
        error={errors["bank_account.pix_key_type"]}
        onChange={(pix_key_type) => change({ pix_key_type })}
      />
      <TextField
        name="bank_account.pix_key"
        label="Chave PIX"
        value={bank.pix_key}
        error={errors["bank_account.pix_key"]}
        onChange={(pix_key) => change({ pix_key })}
      />
    </div>
  );
}

export function DocumentsStep({
  documents,
  errors,
  onChange,
}: {
  documents: DocumentsDraft;
  errors: FieldErrors;
  onChange: (documents: DocumentsDraft) => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      {DOCUMENT_FIELDS.map((field) => (
        <FileField
          key={field.name}
          name={field.name}
          label={field.label}
          file={documents[field.key].file}
          savedName={documents[field.key].savedName}
          error={errors[field.name]}
          onSelect={(file) =>
            onChange({
              ...documents,
              [field.key]: { file, savedName: documents[field.key].savedName },
            })
          }
        />
      ))}
    </div>
  );
}

export function ReviewStep({
  draft,
  truthDeclared,
  onTruthDeclared,
  onEdit,
}: {
  draft: RegistrationDraft;
  truthDeclared: boolean;
  onTruthDeclared: (checked: boolean) => void;
  onEdit: (step: FormStep) => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <ReviewSection title="Empresa" onEdit={() => onEdit(1)}>
        <ReviewLine label="CNPJ" value={draft.company.cnpj} />
        <ReviewLine label="Razão social" value={draft.company.legal_name} />
        <ReviewLine label="Nome fantasia" value={draft.company.trade_name} />
        <ReviewLine label="Data de abertura" value={draft.company.opening_date} />
        <ReviewLine label="E-mail" value={draft.company.email} />
        <ReviewLine label="Telefone" value={draft.company.phone} />
        <ReviewLine label="Site" value={draft.company.website} />
      </ReviewSection>
      <ReviewSection title="Endereço" onEdit={() => onEdit(2)}>
        <ReviewLine label="CEP" value={draft.address.postal_code} />
        <ReviewLine label="Logradouro" value={draft.address.street} />
        <ReviewLine label="Bairro" value={draft.address.neighborhood} />
        <ReviewLine label="Cidade" value={draft.address.city} />
        <ReviewLine label="UF" value={draft.address.uf} />
        <ReviewLine label="Complemento" value={draft.address.complement} />
      </ReviewSection>
      <ReviewSection title="Representante" onEdit={() => onEdit(3)}>
        <ReviewLine label="Nome completo" value={draft.legalRepresentative.full_name} />
        <ReviewLine label="CPF" value={draft.legalRepresentative.cpf} />
        <ReviewLine label="RG" value={draft.legalRepresentative.rg} />
        <ReviewLine label="Data de nascimento" value={draft.legalRepresentative.birth_date} />
        <ReviewLine label="Cargo" value={draft.legalRepresentative.role} />
        <ReviewLine label="Foto" value={fileSlotName(draft.legalRepresentative.photo)} />
      </ReviewSection>
      <ReviewSection title="Banco" onEdit={() => onEdit(4)}>
        <ReviewLine label="Banco" value={draft.bankAccount.bank_name} />
        <ReviewLine label="Agência" value={draft.bankAccount.agency} />
        <ReviewLine label="Conta com dígito" value={draft.bankAccount.account_number} />
        <ReviewLine label="Tipo de conta" value={draft.bankAccount.account_type} />
        <ReviewLine label="Tipo de chave PIX" value={draft.bankAccount.pix_key_type} />
        <ReviewLine label="Chave PIX" value={draft.bankAccount.pix_key} />
      </ReviewSection>
      <ReviewSection title="Documentos" onEdit={() => onEdit(5)}>
        <ReviewLine label="Cartão CNPJ" value={fileSlotName(draft.documents.cnpj_card)} />
        <ReviewLine
          label="Comprovante de endereço da empresa"
          value={fileSlotName(draft.documents.company_address_proof)}
        />
        <ReviewLine
          label="Documento de identidade do representante legal"
          value={fileSlotName(draft.documents.legal_rep_id)}
        />
        <ReviewLine
          label="Comprovante bancário"
          value={fileSlotName(draft.documents.bank_proof)}
        />
      </ReviewSection>
      <label className="flex items-center gap-2 text-label text-text">
        <input
          type="checkbox"
          name="truth_declared"
          checked={truthDeclared}
          onChange={(event) => onTruthDeclared(event.target.checked)}
        />
        Declaração de veracidade
      </label>
    </div>
  );
}

function ReviewSection({
  title,
  onEdit,
  children,
}: {
  title: string;
  onEdit: () => void;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2 rounded-control border border-border px-card-x py-card-y">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-card-title text-text-strong">{title}</h2>
        <button
          type="button"
          onClick={onEdit}
          className="h-button rounded-control border border-border-input bg-background px-3 text-button text-text-strong"
        >
          Editar
        </button>
      </div>
      {children}
    </section>
  );
}

function ReviewLine({ label, value }: { label: string; value: string }) {
  return (
    <p className="text-input text-text">
      <span className="text-text-muted">{label}: </span>
      {value}
    </p>
  );
}

function fileSlotName(slot: FileSlot): string {
  if (slot.file !== null) {
    return slot.file.name;
  }
  return slot.savedName ?? "";
}
