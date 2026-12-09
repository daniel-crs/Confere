import { z } from 'zod';

const REQUIRED_FIELD = 'Campo obrigatório.';
const INVALID_EMAIL = 'E-mail inválido.';

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value !== '';
}

function isLoginEmail(value: string): boolean {
  const atSign = value.indexOf('@');
  if (atSign <= 0 || atSign !== value.lastIndexOf('@')) {
    return false;
  }
  const domain = value.slice(atSign + 1);
  const dot = domain.indexOf('.');
  return dot > 0 && dot < domain.length - 1;
}

const emailField = z.unknown().superRefine((value, ctx) => {
  if (!isNonEmptyString(value)) {
    ctx.addIssue({ code: 'custom', message: REQUIRED_FIELD });
    return;
  }
  if (!isLoginEmail(value)) {
    ctx.addIssue({ code: 'custom', message: INVALID_EMAIL });
  }
});

const passwordField = z.unknown().superRefine((value, ctx) => {
  if (!isNonEmptyString(value)) {
    ctx.addIssue({ code: 'custom', message: REQUIRED_FIELD });
  }
});

export const loginSchema = z
  .strictObject({
    email: emailField,
    password: passwordField,
  })
  .transform((body): LoginBody => {
    if (!isNonEmptyString(body.email) || !isNonEmptyString(body.password)) {
      throw new Error('Corpo de login aceito sem e-mail e senha.');
    }
    return { email: body.email, password: body.password };
  });

export type LoginBody = {
  email: string;
  password: string;
};
