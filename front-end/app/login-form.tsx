"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  loginSessionFromBody,
  storeLogin,
  visibleLoginFailure,
} from "./login-session";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [failureMessage, setFailureMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submitDisabled = email === "" || password === "" || submitting;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (email === "" || password === "" || submitting) {
      return;
    }

    setSubmitting(true);
    setFailureMessage("");
    try {
      const result = await submitLogin(email, password);
      if (result.kind === "authenticated") {
        router.push("/home");
        return;
      }
      if (result.kind === "rejected") {
        setFailureMessage(result.message);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main>
      <div className="container-page py-16">
        <form
          className="mx-auto flex w-full max-w-md flex-col gap-4 rounded-card bg-surface px-card-x py-login-card-y"
          noValidate
          onSubmit={onSubmit}
        >
          <h1 className="text-login-title text-text-strong">Entrar</h1>
          <div className="flex flex-col gap-2">
            <label className="text-label text-text" htmlFor="email">
              E-mail
            </label>
            <input
              id="email"
              name="email"
              type="text"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="h-input rounded-control border border-border-input bg-background px-3 text-input text-text"
            />
          </div>
          <div className="flex flex-col gap-2">
            <label className="text-label text-text" htmlFor="password">
              Senha
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="h-input rounded-control border border-border-input bg-background px-3 text-input text-text"
            />
          </div>
          {failureMessage !== "" ? (
            <p className="text-alert text-text" role="alert">
              {failureMessage}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={submitDisabled}
            className="h-button rounded-control bg-primary text-button text-text-strong disabled:cursor-not-allowed disabled:opacity-50"
          >
            Entrar
          </button>
        </form>
      </div>
    </main>
  );
}

type LoginResult =
  | { kind: "authenticated" }
  | { kind: "rejected"; message: string }
  | { kind: "unchanged" };

async function submitLogin(email: string, password: string): Promise<LoginResult> {
  let response: Response;
  try {
    response = await fetch("/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
  } catch (error) {
    if (error instanceof TypeError) {
      return { kind: "unchanged" };
    }
    throw error;
  }

  const body = await readJson(response);
  if (response.status === 200) {
    const session = loginSessionFromBody(body);
    if (session === null) {
      return { kind: "unchanged" };
    }
    storeLogin(session);
    return { kind: "authenticated" };
  }
  if (response.status === 400 || response.status === 401) {
    return { kind: "rejected", message: visibleLoginFailure(body) };
  }
  return { kind: "unchanged" };
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch (error) {
    if (error instanceof SyntaxError) {
      return null;
    }
    throw error;
  }
}
