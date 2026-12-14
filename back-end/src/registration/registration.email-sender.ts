import type { RegistrationView } from './registration.repository.js';

export const EMAIL_SENDER_PROCESS_ENV = 'CONFERE_EMAIL_SENDER';
export const FAILING_EMAIL_SENDER = 'fail';
export const EMAIL_RECIPIENT_PROCESS_ENV = 'CONFERE_EMAIL_RECIPIENT';

const EMAIL_SEND_DID_NOT_COMPLETE = 'O envio do cadastro não concluiu.';

export type RegistrationEmailAttachment = {
  filename: string;
  contentType: string;
  content: Buffer;
};

export abstract class RegistrationEmailSender {
  abstract send(
    registration: RegistrationView,
    attachments: readonly RegistrationEmailAttachment[],
  ): Promise<string>;
}

export class DefaultRegistrationEmailSender extends RegistrationEmailSender {
  async send(
    _registration: RegistrationView,
    _attachments: readonly RegistrationEmailAttachment[],
  ): Promise<string> {
    const recipient = process.env[EMAIL_RECIPIENT_PROCESS_ENV];
    if (typeof recipient === 'string' && recipient.length > 0) {
      return recipient;
    }
    throw new Error(EMAIL_SEND_DID_NOT_COMPLETE);
  }
}

export class FailingRegistrationEmailSender extends RegistrationEmailSender {
  send(
    _registration: RegistrationView,
    _attachments: readonly RegistrationEmailAttachment[],
  ): Promise<string> {
    throw new Error(EMAIL_SEND_DID_NOT_COMPLETE);
  }
}

export function registrationEmailSenderFromProcess(): RegistrationEmailSender {
  if (process.env[EMAIL_SENDER_PROCESS_ENV] === FAILING_EMAIL_SENDER) {
    return new FailingRegistrationEmailSender();
  }
  return new DefaultRegistrationEmailSender();
}
