"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { LoginForm } from "../login-form";
import { loginSessionFromStored, readStoredLoginRaw } from "../login-session";

const EMPTY_HOME_MESSAGE = "Você ainda não tem um cadastro salvo";
const CHECKLIST_TITLE = "O que você vai precisar";
const CHECKLIST = [
  "Cartão CNPJ",
  "comprovante de endereço da empresa",
  "documento de identidade do representante legal",
  "comprovante bancário",
] as const;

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
    return <RegisteredHome />;
  }

  return (
    <EmptyHome
      token={session.token}
      onUnauthenticated={showLogin}
    />
  );
}

function RegisteredHome() {
  return (
    <main>
      <div className="container-page py-16">
        <h1 className="text-login-title text-text-strong">Home com cadastro</h1>
      </div>
    </main>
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

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

function subscribeToLoginStore(): () => void {
  return () => {};
}

function emptyLoginStore(): string | null {
  return null;
}
