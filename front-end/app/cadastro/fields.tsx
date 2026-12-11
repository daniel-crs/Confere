"use client";

const primaryButtonClass =
  "h-button w-full rounded-control bg-primary text-button text-text-strong disabled:cursor-not-allowed disabled:opacity-50";

const secondaryButtonClass =
  "h-button w-full rounded-control border border-border-input bg-background px-3 text-button text-text-strong";

export function TextField({
  name,
  label,
  value,
  error,
  onChange,
  placeholder,
}: {
  name: string;
  label: string;
  value: string;
  error?: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  const errorId = `${name}-error`;
  return (
    <div className="flex flex-col gap-2">
      <FieldLabel name={name} label={label} />
      <input
        id={name}
        name={name}
        type="text"
        autoComplete="off"
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error !== undefined}
        aria-describedby={error !== undefined ? errorId : undefined}
        className="h-input rounded-control border border-border-input bg-background px-3 text-input text-text"
      />
      <FieldAlert id={errorId} message={error} />
    </div>
  );
}

export function FileField({
  name,
  label,
  file,
  savedName = null,
  error,
  onSelect,
}: {
  name: string;
  label: string;
  file: File | null;
  savedName?: string | null;
  error?: string;
  onSelect: (file: File | null) => void;
}) {
  const errorId = `${name}-error`;
  const visibleName = file?.name ?? savedName ?? "";
  return (
    <div className="flex flex-col gap-2">
      <FieldLabel name={name} label={label} />
      <input
        id={name}
        name={name}
        type="file"
        onChange={(event) => onSelect(event.target.files?.[0] ?? null)}
        aria-invalid={error !== undefined}
        aria-describedby={error !== undefined ? errorId : undefined}
        className="text-input text-text"
      />
      {visibleName !== "" ? (
        <p className="text-card-support text-text-muted">{visibleName}</p>
      ) : null}
      <FieldAlert id={errorId} message={error} />
    </div>
  );
}

export function PrimaryButton({
  label,
  onClick,
  disabled = false,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={primaryButtonClass}
    >
      {label}
    </button>
  );
}

export function SecondaryButton({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick} className={secondaryButtonClass}>
      {label}
    </button>
  );
}

function FieldLabel({ name, label }: { name: string; label: string }) {
  return (
    <label className="text-label text-text" htmlFor={name}>
      {label} <span className="text-card-support text-text-muted">{name}</span>
    </label>
  );
}

function FieldAlert({ id, message }: { id: string; message?: string }) {
  if (message === undefined) {
    return null;
  }
  return (
    <p id={id} className="text-alert text-text" role="alert">
      {message}
    </p>
  );
}
