const LOGIN_STORAGE_KEY = "confere.login";

export type LoginSession = {
  token: string;
  has_registration: boolean;
};

export function readStoredLoginRaw(): string | null {
  return sessionStorage.getItem(LOGIN_STORAGE_KEY);
}

export function loginSessionFromStored(raw: string | null): LoginSession | null {
  if (raw === null) {
    return null;
  }
  try {
    return toLoginSession(JSON.parse(raw));
  } catch (error) {
    if (error instanceof SyntaxError) {
      return null;
    }
    throw error;
  }
}

export function storeLogin(session: LoginSession): void {
  sessionStorage.setItem(
    LOGIN_STORAGE_KEY,
    JSON.stringify({
      token: session.token,
      has_registration: session.has_registration,
    }),
  );
}

export function storeCompletedRegistration(token: string): void {
  storeLogin({
    token,
    has_registration: true,
  });
}

export function loginSessionFromBody(body: unknown): LoginSession | null {
  return toLoginSession(body);
}

export function visibleLoginFailure(body: unknown): string {
  const error = errorEnvelope(body);
  if (error === null) {
    return "";
  }
  const fieldMessage = fieldMessages(error.fields);
  if (fieldMessage !== "") {
    return fieldMessage;
  }
  return typeof error.message === "string" ? error.message : "";
}

function toLoginSession(value: unknown): LoginSession | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  if (!("token" in value) || !("has_registration" in value)) {
    return null;
  }
  const { token, has_registration } = value;
  if (typeof token !== "string" || token === "") {
    return null;
  }
  if (typeof has_registration !== "boolean") {
    return null;
  }
  return { token, has_registration };
}

type ErrorBody = {
  message?: unknown;
  fields?: Array<{ message?: unknown }>;
};

function errorEnvelope(body: unknown): ErrorBody | null {
  if (typeof body !== "object" || body === null || !("error" in body)) {
    return null;
  }
  const error = body.error;
  if (typeof error !== "object" || error === null) {
    return null;
  }
  return error;
}

function fieldMessages(fields: ErrorBody["fields"]): string {
  if (fields === undefined) {
    return "";
  }
  return fields
    .map((field) => field.message)
    .filter((message): message is string => typeof message === "string" && message !== "")
    .join(" ");
}
