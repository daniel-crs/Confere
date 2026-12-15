"use client";

import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { LoginForm } from "../login-form";
import { loginSessionFromStored, readStoredLoginRaw } from "../login-session";
import {
  registrationSnapshotFromBody,
  storeRegistrationEdit,
  type FormStep,
} from "../registration-draft";

const EMPTY_HOME_MESSAGE = "Você ainda não tem um cadastro salvo";
const CHECKLIST_TITLE = "O que você vai precisar";
const CHECKLIST = [
  "Cartão CNPJ",
  "comprovante de endereço da empresa",
  "documento de identidade do representante legal",
  "comprovante bancário",
] as const;
const STATUS_NOT_SENT = "Cadastro ainda não enviado";
const HISTORY_EMPTY = "Nenhum envio realizado.";
const SEND_FAILED_MESSAGE = "Não foi possível enviar o cadastro.";

const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  cnpj_card: "Cartão CNPJ",
  company_address_proof: "Comprovante de endereço da empresa",
  legal_rep_id: "Documento de identidade do representante legal",
  bank_proof: "Comprovante bancário",
};

type FileView = {
  id: string;
  mime_type: string;
  size_bytes: number;
  original_filename: string;
  download_path: string;
  created_at: string;
};

type RegistrationView = {
  id: string;
  truth_declared_at: string;
  created_at: string;
  updated_at: string;
  email_send_status: {
    state: "not_sent" | "sent";
    last_sent_at: string | null;
  };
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
    photo: FileView;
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
    file: FileView;
  }>;
};

type EmailSendView = {
  id: string;
  sent_at: string;
  recipient: string;
};

export default function HomePage() {
  const raw = useSyncExternalStore(
    subscribeToLoginStore,
    readStoredLoginRaw,
    emptyLoginStore,
  );
  const session = loginSessionFromStored(raw);
  const [forcedLogin, setForcedLogin] = useState(false);
  const showLogin = useCallback(() => {
    setForcedLogin(true);
  }, []);

  if (forcedLogin || session === null) {
    return <LoginForm />;
  }

  if (session.has_registration) {
    return (
      <RegisteredHome
        token={session.token}
        onUnauthenticated={showLogin}
      />
    );
  }

  return (
    <EmptyHome
      token={session.token}
      onUnauthenticated={showLogin}
    />
  );
}

function RegisteredHome({
  token,
  onUnauthenticated,
}: {
  token: string;
  onUnauthenticated: () => void;
}) {
  const router = useRouter();
  const [registration, setRegistration] = useState<RegistrationView | null>(null);
  const [emailSends, setEmailSends] = useState<EmailSendView[] | null>(null);
  const [sendFailed, setSendFailed] = useState(false);
  const sendInFlight = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    void loadRegisteredHome(token, controller.signal).then((outcome) => {
      if (!active) {
        return;
      }
      if (outcome.status === "unauthenticated") {
        onUnauthenticated();
        return;
      }
      if (outcome.status === "ok") {
        setRegistration(outcome.registration);
        setEmailSends(outcome.emailSends);
      }
    });
    return () => {
      active = false;
      controller.abort();
    };
  }, [onUnauthenticated, token]);

  if (registration === null || emailSends === null) {
    return (
      <main>
        <div className="container-page py-16" />
      </main>
    );
  }

  const statusText =
    registration.email_send_status.state === "not_sent" ||
    registration.email_send_status.last_sent_at === null
      ? STATUS_NOT_SENT
      : `Enviado em ${registration.email_send_status.last_sent_at}`;

  function openEditor(mode: "update" | "edit", step: FormStep) {
    if (loginSessionFromStored(readStoredLoginRaw()) === null) {
      onUnauthenticated();
      return;
    }
    const snapshot = registrationSnapshotFromBody(registration);
    if (snapshot === null) {
      return;
    }
    storeRegistrationEdit({ mode, step, snapshot });
    router.push("/cadastro");
  }

  async function sendByEmail() {
    if (sendInFlight.current) {
      return;
    }
    if (loginSessionFromStored(readStoredLoginRaw()) === null) {
      onUnauthenticated();
      return;
    }
    sendInFlight.current = true;
    try {
      const posted = await postEmailSend(token);
      if (!mounted.current) {
        return;
      }
      if (posted.status === "unauthenticated") {
        onUnauthenticated();
        return;
      }
      if (posted.status === "failed") {
        setSendFailed(true);
        return;
      }
      if (posted.status !== "sent") {
        return;
      }
      setSendFailed(false);
      const outcome = await loadRegisteredHome(token, new AbortController().signal);
      if (!mounted.current) {
        return;
      }
      if (outcome.status === "unauthenticated") {
        onUnauthenticated();
        return;
      }
      if (outcome.status === "ok") {
        setRegistration(outcome.registration);
        setEmailSends(outcome.emailSends);
        setSendFailed(false);
      }
    } finally {
      sendInFlight.current = false;
    }
  }

  return (
    <main>
      <div className="container-page flex flex-col gap-4 py-16">
        <h1 className="text-login-title text-text-strong">Home com cadastro</h1>
        <div className="flex flex-wrap gap-4">
          <button
            type="button"
            onClick={() => openEditor("update", 1)}
            className="h-button w-fit rounded-control bg-primary px-4 text-button text-text-strong"
          >
            Atualizar dados
          </button>
          <button
            type="button"
            onClick={() => {
              void sendByEmail();
            }}
            className="h-button w-fit rounded-control bg-primary px-4 text-button text-text-strong"
          >
            Enviar por e-mail
          </button>
        </div>
        {sendFailed ? (
          <p className="text-alert text-text" role="alert">
            {SEND_FAILED_MESSAGE}
          </p>
        ) : null}

        <section className="flex flex-col gap-2 rounded-control border border-border px-card-x py-card-y">
          <h2 className="text-card-title text-text-strong">Status de envio</h2>
          <p className="text-input text-text">{statusText}</p>
        </section>

        <section className="flex flex-col gap-2 rounded-control border border-border px-card-x py-card-y">
          <h2 className="text-card-title text-text-strong">Histórico de envios</h2>
          {emailSends.length === 0 ? (
            <p className="text-input text-text">{HISTORY_EMPTY}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {emailSends.map((send) => (
                <li key={send.id} className="text-input text-text">
                  <span className="text-text-muted">Enviado em </span>
                  {send.sent_at}
                  <span className="text-text-muted"> para </span>
                  {send.recipient}
                </li>
              ))}
            </ul>
          )}
        </section>

        <HomeSection title="Empresa" onEdit={() => openEditor("edit", 1)}>
          <HomeLine label="CNPJ" value={registration.company.cnpj} />
          <HomeLine label="Razão social" value={registration.company.legal_name} />
          <HomeLine
            label="Nome fantasia"
            value={registration.company.trade_name ?? ""}
          />
          <HomeLine
            label="Data de abertura"
            value={registration.company.opening_date}
          />
          <HomeLine label="E-mail" value={registration.company.email} />
          <HomeLine label="Telefone" value={registration.company.phone} />
          <HomeLine label="Site" value={registration.company.website ?? ""} />
        </HomeSection>

        <HomeSection title="Endereço" onEdit={() => openEditor("edit", 2)}>
          <HomeLine label="CEP" value={registration.address.postal_code} />
          <HomeLine label="Logradouro" value={registration.address.street} />
          <HomeLine label="Bairro" value={registration.address.neighborhood} />
          <HomeLine label="Cidade" value={registration.address.city} />
          <HomeLine label="UF" value={registration.address.uf} />
          <HomeLine
            label="Complemento"
            value={registration.address.complement ?? ""}
          />
        </HomeSection>

        <HomeSection title="Representante" onEdit={() => openEditor("edit", 3)}>
          <HomeLine
            label="Nome completo"
            value={registration.legal_representative.full_name}
          />
          <HomeLine label="CPF" value={registration.legal_representative.cpf} />
          <HomeLine label="RG" value={registration.legal_representative.rg} />
          <HomeLine
            label="Data de nascimento"
            value={registration.legal_representative.birth_date}
          />
          <HomeLine label="Cargo" value={registration.legal_representative.role} />
          <FileDownload
            label="Foto"
            file={registration.legal_representative.photo}
            token={token}
            onUnauthenticated={onUnauthenticated}
          />
        </HomeSection>

        <HomeSection title="Banco" onEdit={() => openEditor("edit", 4)}>
          <HomeLine label="Banco" value={registration.bank_account.bank_name} />
          <HomeLine label="Agência" value={registration.bank_account.agency} />
          <HomeLine
            label="Conta com dígito"
            value={registration.bank_account.account_number}
          />
          <HomeLine
            label="Tipo de conta"
            value={registration.bank_account.account_type}
          />
          <HomeLine
            label="Tipo de chave PIX"
            value={registration.bank_account.pix_key_type ?? ""}
          />
          <HomeLine
            label="Chave PIX"
            value={registration.bank_account.pix_key ?? ""}
          />
        </HomeSection>

        <HomeSection title="Documentos" onEdit={() => openEditor("edit", 5)}>
          {registration.documents.map((document) => (
            <FileDownload
              key={document.document_type}
              label={
                DOCUMENT_TYPE_LABELS[document.document_type] ??
                document.document_type
              }
              file={document.file}
              token={token}
              onUnauthenticated={onUnauthenticated}
            />
          ))}
        </HomeSection>
      </div>
    </main>
  );
}

function HomeSection({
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

function HomeLine({ label, value }: { label: string; value: string }) {
  return (
    <p className="text-input text-text">
      <span className="text-text-muted">{label}: </span>
      {value}
    </p>
  );
}

function FileDownload({
  label,
  file,
  token,
  onUnauthenticated,
}: {
  label: string;
  file: FileView;
  token: string;
  onUnauthenticated: () => void;
}) {
  const [busy, setBusy] = useState(false);

  async function download() {
    if (busy) {
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(file.download_path, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (response.status === 401) {
        onUnauthenticated();
        return;
      }
      if (!response.ok) {
        return;
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = file.original_filename;
      anchor.click();
      URL.revokeObjectURL(objectUrl);
    } catch (error) {
      if (error instanceof TypeError) {
        return;
      }
      throw error;
    } finally {
      setBusy(false);
    }
  }

  return (
    <p className="text-input text-text">
      <span className="text-text-muted">{label}: </span>
      <button
        type="button"
        onClick={() => {
          void download();
        }}
        disabled={busy}
        className="text-info underline"
      >
        {file.original_filename}
      </button>
    </p>
  );
}

function EmptyHome({
  token,
  onUnauthenticated,
}: {
  token: string;
  onUnauthenticated: () => void;
}) {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    void lookupRegistration(token, controller.signal).then((outcome) => {
      if (!active) {
        return;
      }
      if (outcome === "empty") {
        setReady(true);
        return;
      }
      if (outcome === "unauthenticated") {
        onUnauthenticated();
      }
    });
    return () => {
      active = false;
      controller.abort();
    };
  }, [onUnauthenticated, token]);

  function startRegistration() {
    if (loginSessionFromStored(readStoredLoginRaw()) === null) {
      onUnauthenticated();
      return;
    }
    router.push("/cadastro");
  }

  if (!ready) {
    return (
      <main>
        <div className="container-page py-16" />
      </main>
    );
  }

  return (
    <main>
      <div className="container-page py-16">
        <section className="mx-auto flex w-full max-w-md flex-col gap-4 rounded-card bg-surface px-card-x py-login-card-y">
          <h1 className="text-login-title text-text-strong">{EMPTY_HOME_MESSAGE}</h1>
          <h2 className="text-card-title text-text-strong">{CHECKLIST_TITLE}</h2>
          <ul className="flex list-disc flex-col gap-2 pl-5 text-login-subtitle text-text">
            {CHECKLIST.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <button
            type="button"
            onClick={startRegistration}
            className="h-button rounded-control bg-primary text-button text-text-strong"
          >
            Iniciar cadastro
          </button>
        </section>
      </div>
    </main>
  );
}

type LoadOutcome =
  | { status: "unauthenticated" }
  | { status: "unavailable" }
  | {
      status: "ok";
      registration: RegistrationView;
      emailSends: EmailSendView[];
    };

type EmailSendPostOutcome =
  | { status: "sent" }
  | { status: "unauthenticated" }
  | { status: "failed" }
  | { status: "unavailable" };

async function postEmailSend(token: string): Promise<EmailSendPostOutcome> {
  try {
    const response = await fetch("/v1/registrations/me/email-sends", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (response.status === 401) {
      return { status: "unauthenticated" };
    }
    if (response.status === 201) {
      return { status: "sent" };
    }
    if (
      response.status === 404 ||
      response.status === 500 ||
      response.status >= 400
    ) {
      return { status: "failed" };
    }
    return { status: "unavailable" };
  } catch (error) {
    if (error instanceof TypeError) {
      return { status: "failed" };
    }
    throw error;
  }
}

async function loadRegisteredHome(
  token: string,
  signal: AbortSignal,
): Promise<LoadOutcome> {
  try {
    const [registrationResponse, emailSendsResponse] = await Promise.all([
      fetch("/v1/registrations/me", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
        signal,
      }),
      fetch("/v1/registrations/me/email-sends", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
        signal,
      }),
    ]);

    if (
      registrationResponse.status === 401 ||
      emailSendsResponse.status === 401
    ) {
      return { status: "unauthenticated" };
    }

    if (!registrationResponse.ok || !emailSendsResponse.ok) {
      return { status: "unavailable" };
    }

    const registrationBody: unknown = await registrationResponse.json();
    const emailSendsBody: unknown = await emailSendsResponse.json();
    const registration = asRegistrationView(registrationBody);
    const emailSends = asEmailSends(emailSendsBody);
    if (registration === null || emailSends === null) {
      return { status: "unavailable" };
    }

    return {
      status: "ok",
      registration,
      emailSends,
    };
  } catch (error) {
    if (isAbortError(error) || error instanceof TypeError) {
      return { status: "unavailable" };
    }
    throw error;
  }
}

async function lookupRegistration(
  token: string,
  signal: AbortSignal,
): Promise<"empty" | "unauthenticated" | "unavailable"> {
  try {
    const response = await fetch("/v1/registrations/me", {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal,
    });
    if (response.status === 401) {
      return "unauthenticated";
    }
    if (response.status === 404) {
      return "empty";
    }
    return "unavailable";
  } catch (error) {
    if (isAbortError(error) || error instanceof TypeError) {
      return "unavailable";
    }
    throw error;
  }
}

function asRegistrationView(value: unknown): RegistrationView | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  if (
    !("company" in value) ||
    !("address" in value) ||
    !("legal_representative" in value) ||
    !("bank_account" in value) ||
    !("documents" in value) ||
    !("email_send_status" in value)
  ) {
    return null;
  }
  return value as RegistrationView;
}

function asEmailSends(value: unknown): EmailSendView[] | null {
  if (typeof value !== "object" || value === null || !("email_sends" in value)) {
    return null;
  }
  const { email_sends } = value;
  if (!Array.isArray(email_sends)) {
    return null;
  }
  return email_sends as EmailSendView[];
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

function subscribeToLoginStore(): () => void {
  return () => {};
}

function emptyLoginStore(): string | null {
  return null;
}
