"use client";

import { useSyncExternalStore } from "react";
import { LoginForm } from "../login-form";
import {
  loginSessionFromStored,
  readStoredLoginRaw,
} from "../login-session";

export default function HomePage() {
  const raw = useSyncExternalStore(
    subscribeToLoginStore,
    readStoredLoginRaw,
    emptyLoginStore,
  );
  const session = loginSessionFromStored(raw);

  if (session === null) {
    return <LoginForm />;
  }

  const marker = session.has_registration ? "Home com cadastro" : "Home vazia";

  return (
    <main>
      <div className="container-page py-16">
        <h1 className="text-login-title text-text-strong">{marker}</h1>
      </div>
    </main>
  );
}

function subscribeToLoginStore(): () => void {
  return () => {};
}

function emptyLoginStore(): string | null {
  return null;
}
