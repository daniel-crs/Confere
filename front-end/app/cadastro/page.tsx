"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { LoginForm } from "../login-form";
import {
  loginSessionFromStored,
  readStoredLoginRaw,
  storeCompletedRegistration,
} from "../login-session";
import {
  clearRegistrationEdit,
  emptyRegistrationDraft,
  hasFieldErrors,
  messageFromErrorBody,
  nextWizardStep,
  postalAddressFromBody,
  postalLookupDigits,
  previousWizardStep,
  readRegistrationEdit,
  readRegistrationEditRevision,
  registrationDraftFromSnapshot,
  registrationFormData,
  registrationSnapshotFromBody,
  subscribeRegistrationEdit,
  validateRegistrationDraft,
  validateWizardStep,
  WIZARD_STEP_TITLES,
  type FieldErrors,
  type FormStep,
  type RegistrationDraft,
  type RegistrationSnapshot,
  type WizardStep,
} from "../registration-draft";
import { PrimaryButton, SecondaryButton } from "./fields";
import {
  AddressStep,
  BankStep,
  CompanyStep,
  DocumentsStep,
  RepresentativeStep,
  ReviewStep,
} from "./steps";

const POSTAL_MISS = "CEP não encontrado.";

export default function CadastroPage() {
  const raw = useSyncExternalStore(
    subscribeToLoginStore,
    readStoredLoginRaw,
    emptyLoginStore,
  );
  const session = loginSessionFromStored(raw);
  const editRevision = useSyncExternalStore(
    subscribeRegistrationEdit,
    readRegistrationEditRevision,
    emptyRegistrationEditRevision,
  );
  const [forcedLogin, setForcedLogin] = useState(false);
  const showLogin = useCallback(() => {
    setForcedLogin(true);
  }, []);

  if (forcedLogin || session === null) {
    return <LoginForm />;
  }

  return <RegistrationWizard key={editRevision} onSessionLost={showLogin} />;
}

function RegistrationWizard({ onSessionLost }: { onSessionLost: () => void }) {
  const router = useRouter();
  const [editor] = useState(initialRegistrationEditor);
  const [step, setStep] = useState<WizardStep>(editor.step);
  const [draft, setDraft] = useState<RegistrationDraft>(editor.draft);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [returnAfterStep, setReturnAfterStep] = useState<FormStep | undefined>(
    editor.returnAfterStep,
  );
  const [postalNotice, setPostalNotice] = useState("");
  const [truthDeclared, setTruthDeclared] = useState(false);
  const [submitMessage, setSubmitMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [ready, setReady] = useState(editor.ready);
  const postalRequest = useRef(0);
  const submitLock = useRef(false);

  useEffect(() => {
    if (!editor.updating) {
      clearRegistrationEdit();
      return;
    }
    if (editor.ready) {
      return;
    }
    const session = loginSessionFromStored(readStoredLoginRaw());
    if (session === null) {
      onSessionLost();
      return;
    }
    const controller = new AbortController();
    let active = true;
    void loadRegistrationSnapshot(session.token, controller.signal).then((outcome) => {
      if (!active) {
        return;
      }
      if (outcome === "unauthenticated") {
        onSessionLost();
        return;
      }
      if (outcome !== "unavailable") {
        setDraft(registrationDraftFromSnapshot(outcome));
        setStep(1);
      }
      setReady(true);
    });
    return () => {
      active = false;
      controller.abort();
    };
  }, [editor, onSessionLost]);

  function continueStep() {
    if (!hasStoredSession()) {
      onSessionLost();
      return;
    }
    if (step === 6) {
      return;
    }
    const stepErrors = validateWizardStep(step, draft);
    setErrors(stepErrors);
    if (hasFieldErrors(stepErrors)) {
      return;
    }
    setErrors({});
    if (returnAfterStep === step) {
      setReturnAfterStep(undefined);
      setStep(6);
      return;
    }
    setStep(nextWizardStep(step));
  }

  function goBack() {
    if (!hasStoredSession()) {
      onSessionLost();
      return;
    }
    setErrors({});
    setSubmitMessage("");
    if (step === 1) {
      leaveWizard();
      return;
    }
    setStep(previousWizardStep(step));
  }

  function leaveWizard() {
    clearRegistrationEdit();
    router.push("/home");
  }

  function goToPanel() {
    if (!hasStoredSession()) {
      onSessionLost();
      return;
    }
    leaveWizard();
  }

  function editSection(target: FormStep) {
    if (!hasStoredSession()) {
      onSessionLost();
      return;
    }
    setSubmitMessage("");
    setErrors({});
    setReturnAfterStep(target);
    setStep(target);
  }

  function changePostalCode(postalCode: string) {
    setDraft((current) => ({
      ...current,
      address: { ...current.address, postal_code: postalCode },
    }));
    const lookup = postalLookupDigits(postalCode);
    const requestId = postalRequest.current + 1;
    postalRequest.current = requestId;
    if (lookup.status === "skip") {
      setPostalNotice("");
      return;
    }
    setPostalNotice("");
    void lookupPostalCode(lookup.digits, requestId);
  }

  async function lookupPostalCode(digits: string, requestId: number) {
    const session = loginSessionFromStored(readStoredLoginRaw());
    if (session === null) {
      onSessionLost();
      return;
    }
    let response: Response;
    try {
      response = await fetch(`/v1/postal-codes/${digits}`, {
        headers: { Authorization: `Bearer ${session.token}` },
        cache: "no-store",
      });
    } catch (error) {
      if (error instanceof TypeError) {
        return;
      }
      throw error;
    }
    if (requestId !== postalRequest.current) {
      return;
    }
    if (response.status === 401) {
      onSessionLost();
      return;
    }
    if (response.status === 404) {
      setPostalNotice(POSTAL_MISS);
      return;
    }
    if (response.status !== 200) {
      return;
    }
    const parsed = postalAddressFromBody(await readJson(response));
    if (requestId !== postalRequest.current || !parsed.found) {
      return;
    }
    setDraft((current) => ({
      ...current,
      address: {
        ...current.address,
        street: parsed.address.street,
        neighborhood: parsed.address.neighborhood,
        city: parsed.address.city,
        uf: parsed.address.uf,
      },
    }));
    setPostalNotice("");
  }

  async function confirmRegistration() {
    if (submitLock.current) {
      return;
    }
    const session = loginSessionFromStored(readStoredLoginRaw());
    if (session === null) {
      onSessionLost();
      return;
    }
    if (!truthDeclared) {
      return;
    }
    const validation = validateRegistrationDraft(draft);
    if (!validation.valid) {
      setErrors(validation.errors);
      setStep(validation.step);
      return;
    }
    submitLock.current = true;
    setSubmitting(true);
    setSubmitMessage("");
    try {
      const response = session.has_registration
        ? await putRegistration(session.token, draft)
        : await postRegistration(session.token, draft);
      if (response === null) {
        return;
      }
      const saved = session.has_registration
        ? response.status === 200
        : response.status === 201;
      if (saved) {
        clearRegistrationEdit();
        storeCompletedRegistration(session.token);
        router.push("/home");
        return;
      }
      if (response.status === 401) {
        onSessionLost();
        return;
      }
      setSubmitMessage(messageFromErrorBody(await readJson(response)));
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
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
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 rounded-card bg-surface px-card-x py-login-card-y">
          <p className="text-login-subtitle text-text-muted">{step} de 6</p>
          <h1 className="text-login-title text-text-strong">{WIZARD_STEP_TITLES[step]}</h1>
          {step === 1 ? (
            <CompanyStep
              company={draft.company}
              errors={errors}
              onChange={(company) =>
                setDraft((current) => ({ ...current, company }))
              }
            />
          ) : null}
          {step === 2 ? (
            <AddressStep
              address={draft.address}
              errors={errors}
              postalNotice={postalNotice}
              onChange={(address) => {
                if (address.postal_code !== draft.address.postal_code) {
                  changePostalCode(address.postal_code);
                  return;
                }
                setDraft((current) => ({ ...current, address }));
              }}
            />
          ) : null}
          {step === 3 ? (
            <RepresentativeStep
              representative={draft.legalRepresentative}
              errors={errors}
              onChange={(legalRepresentative) =>
                setDraft((current) => ({ ...current, legalRepresentative }))
              }
            />
          ) : null}
          {step === 4 ? (
            <BankStep
              bank={draft.bankAccount}
              errors={errors}
              onChange={(bankAccount) =>
                setDraft((current) => ({ ...current, bankAccount }))
              }
            />
          ) : null}
          {step === 5 ? (
            <DocumentsStep
              documents={draft.documents}
              errors={errors}
              onChange={(documents) =>
                setDraft((current) => ({ ...current, documents }))
              }
            />
          ) : null}
          {step === 6 ? (
            <ReviewStep
              draft={draft}
              truthDeclared={truthDeclared}
              onTruthDeclared={setTruthDeclared}
              onEdit={editSection}
            />
          ) : null}
          <div className="flex gap-4">
            <div className="flex-1">
              <SecondaryButton label="Voltar" onClick={goBack} />
            </div>
            <div className="flex-1">
              {step === 6 ? (
                <SecondaryButton label="Voltar ao painel" onClick={goToPanel} />
              ) : (
                <PrimaryButton label="Continuar" onClick={continueStep} />
              )}
            </div>
          </div>
          {step === 6 ? (
            <PrimaryButton
              label="Confirmar"
              onClick={() => void confirmRegistration()}
              disabled={submitting}
            />
          ) : null}
          {step === 6 && submitMessage !== "" ? (
            <p className="text-alert text-text" role="alert">
              {submitMessage}
            </p>
          ) : null}
        </div>
      </div>
    </main>
  );
}

function hasStoredSession(): boolean {
  return loginSessionFromStored(readStoredLoginRaw()) !== null;
}

function initialRegistrationEditor(): {
  updating: boolean;
  ready: boolean;
  step: WizardStep;
  draft: RegistrationDraft;
  returnAfterStep: FormStep | undefined;
} {
  const session = loginSessionFromStored(readStoredLoginRaw());
  const updating = session !== null && session.has_registration;
  if (!updating) {
    return {
      updating: false,
      ready: true,
      step: 1,
      draft: emptyRegistrationDraft(),
      returnAfterStep: undefined,
    };
  }
  const intent = readRegistrationEdit();
  if (intent === null) {
    return {
      updating: true,
      ready: false,
      step: 1,
      draft: emptyRegistrationDraft(),
      returnAfterStep: undefined,
    };
  }
  return {
    updating: true,
    ready: true,
    step: intent.step,
    draft: registrationDraftFromSnapshot(intent.snapshot),
    returnAfterStep: intent.mode === "edit" ? intent.step : undefined,
  };
}

async function loadRegistrationSnapshot(
  token: string,
  signal: AbortSignal,
): Promise<RegistrationSnapshot | "unauthenticated" | "unavailable"> {
  try {
    const response = await fetch("/v1/registrations/me", {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal,
    });
    if (response.status === 401) {
      return "unauthenticated";
    }
    if (response.status !== 200) {
      return "unavailable";
    }
    const snapshot = registrationSnapshotFromBody(await readJson(response));
    if (snapshot === null) {
      return "unavailable";
    }
    return snapshot;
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

async function putRegistration(
  token: string,
  draft: RegistrationDraft,
): Promise<Response | null> {
  try {
    return await fetch("/v1/registrations/me", {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}` },
      body: registrationFormData(draft),
      cache: "no-store",
    });
  } catch (error) {
    if (error instanceof TypeError) {
      return null;
    }
    throw error;
  }
}

async function postRegistration(
  token: string,
  draft: RegistrationDraft,
): Promise<Response | null> {
  try {
    return await fetch("/v1/registrations", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: registrationFormData(draft),
      cache: "no-store",
    });
  } catch (error) {
    if (error instanceof TypeError) {
      return null;
    }
    throw error;
  }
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

function subscribeToLoginStore(): () => void {
  return () => {};
}

function emptyLoginStore(): string | null {
  return null;
}

function emptyRegistrationEditRevision(): number {
  return 0;
}
