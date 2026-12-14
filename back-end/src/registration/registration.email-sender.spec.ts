import type { RegistrationView } from './registration.repository.js';
import {
  DefaultRegistrationEmailSender,
  EMAIL_RECIPIENT_PROCESS_ENV,
  EMAIL_SENDER_PROCESS_ENV,
  FAILING_EMAIL_SENDER,
  FailingRegistrationEmailSender,
  registrationEmailSenderFromProcess,
} from './registration.email-sender.js';

const registration = { id: 'cadastro' } as RegistrationView;
const attachments: never[] = [];

describe('registrationEmailSenderFromProcess', () => {
  it('devolve o recipient lido no momento do envio', async () => {
    const previousSender = process.env[EMAIL_SENDER_PROCESS_ENV];
    const previousRecipient = process.env[EMAIL_RECIPIENT_PROCESS_ENV];
    delete process.env[EMAIL_SENDER_PROCESS_ENV];
    delete process.env[EMAIL_RECIPIENT_PROCESS_ENV];
    try {
      const sender = registrationEmailSenderFromProcess();
      expect(sender).toBeInstanceOf(DefaultRegistrationEmailSender);
      process.env[EMAIL_RECIPIENT_PROCESS_ENV] = 'primeiro@zello.example';
      await expect(sender.send(registration, attachments)).resolves.toBe(
        'primeiro@zello.example',
      );
      process.env[EMAIL_RECIPIENT_PROCESS_ENV] = 'segundo@zello.example';
      await expect(sender.send(registration, attachments)).resolves.toBe(
        'segundo@zello.example',
      );
    } finally {
      restore(EMAIL_SENDER_PROCESS_ENV, previousSender);
      restore(EMAIL_RECIPIENT_PROCESS_ENV, previousRecipient);
    }
  });

  it('não conclui quando o recipient está ausente ou vazio', async () => {
    const previousSender = process.env[EMAIL_SENDER_PROCESS_ENV];
    const previousRecipient = process.env[EMAIL_RECIPIENT_PROCESS_ENV];
    delete process.env[EMAIL_SENDER_PROCESS_ENV];
    delete process.env[EMAIL_RECIPIENT_PROCESS_ENV];
    try {
      const sender = registrationEmailSenderFromProcess();
      await expect(sender.send(registration, attachments)).rejects.toThrow(
        'O envio do cadastro não concluiu.',
      );
      process.env[EMAIL_RECIPIENT_PROCESS_ENV] = '';
      await expect(sender.send(registration, attachments)).rejects.toThrow(
        'O envio do cadastro não concluiu.',
      );
    } finally {
      restore(EMAIL_SENDER_PROCESS_ENV, previousSender);
      restore(EMAIL_RECIPIENT_PROCESS_ENV, previousRecipient);
    }
  });

  it('escolhe o sender que falha na criação do provider', () => {
    const previousSender = process.env[EMAIL_SENDER_PROCESS_ENV];
    const previousRecipient = process.env[EMAIL_RECIPIENT_PROCESS_ENV];
    process.env[EMAIL_SENDER_PROCESS_ENV] = FAILING_EMAIL_SENDER;
    process.env[EMAIL_RECIPIENT_PROCESS_ENV] = 'equipe@zello.example';
    try {
      const sender = registrationEmailSenderFromProcess();
      expect(sender).toBeInstanceOf(FailingRegistrationEmailSender);
      delete process.env[EMAIL_SENDER_PROCESS_ENV];
      expect(() => sender.send(registration, attachments)).toThrow(
        'O envio do cadastro não concluiu.',
      );
    } finally {
      restore(EMAIL_SENDER_PROCESS_ENV, previousSender);
      restore(EMAIL_RECIPIENT_PROCESS_ENV, previousRecipient);
    }
    expect(registrationEmailSenderFromProcess()).toBeInstanceOf(
      DefaultRegistrationEmailSender,
    );
  });
});

function restore(name: string, value: string | undefined): void {
  if (value === undefined) {
    delete process.env[name];
    return;
  }
  process.env[name] = value;
}
