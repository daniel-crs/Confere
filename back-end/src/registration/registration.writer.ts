import type { PoolClient } from 'pg';
import type {
  RegistrationDraft,
  RegistrationRepository,
  RegistrationUpdateDraft,
  RegistrationUpdateResult,
  RegistrationView,
} from './registration.repository.js';

export const REGISTRATION_WRITER_PROCESS_ENV = 'CONFERE_REGISTRATION_WRITER';
export const FAILING_REGISTRATION_WRITER = 'fail';

export abstract class RegistrationWriter {
  abstract write(
    client: PoolClient,
    draft: RegistrationDraft,
  ): Promise<RegistrationView>;

  abstract update(
    client: PoolClient,
    draft: RegistrationUpdateDraft,
  ): Promise<RegistrationUpdateResult>;
}

export class DatabaseRegistrationWriter extends RegistrationWriter {
  constructor(private readonly registrations: RegistrationRepository) {
    super();
  }

  write(
    client: PoolClient,
    draft: RegistrationDraft,
  ): Promise<RegistrationView> {
    return this.registrations.insertRegistration(client, draft);
  }

  update(
    client: PoolClient,
    draft: RegistrationUpdateDraft,
  ): Promise<RegistrationUpdateResult> {
    return this.registrations.updateRegistration(client, draft);
  }
}

export class FailingRegistrationWriter extends RegistrationWriter {
  write(): Promise<RegistrationView> {
    throw new Error('A gravação do cadastro não concluiu.');
  }

  update(): Promise<RegistrationUpdateResult> {
    throw new Error('A gravação do cadastro não concluiu.');
  }
}

export function registrationWriterFromProcess(
  registrations: RegistrationRepository,
): RegistrationWriter {
  if (
    process.env[REGISTRATION_WRITER_PROCESS_ENV] === FAILING_REGISTRATION_WRITER
  ) {
    return new FailingRegistrationWriter();
  }
  return new DatabaseRegistrationWriter(registrations);
}
