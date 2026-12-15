import {
  ArgumentsHost,
  BadRequestException,
  Catch,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { BaseExceptionFilter, HttpAdapterHost } from '@nestjs/core';

type SchemaIssue = {
  message: string;
  path?: ReadonlyArray<PropertyKey | { key: PropertyKey }>;
};

export type ContractField = {
  name: string;
  message: string;
};

type ErrorEnvelope = {
  error: {
    code: string;
    message: string;
    fields?: ContractField[];
  };
};

type HttpReply = {
  status(code: number): { json(body: ErrorEnvelope): void };
};

@Catch()
@Injectable()
export class ContractExceptionFilter extends BaseExceptionFilter {
  constructor(httpAdapterHost: HttpAdapterHost) {
    super(httpAdapterHost.httpAdapter);
  }

  override catch(exception: unknown, host: ArgumentsHost): void {
    if (exception instanceof UnauthorizedException) {
      this.reply(host, HttpStatus.UNAUTHORIZED, {
        error: {
          code: 'invalid_credentials',
          message: 'E-mail ou senha inválidos.',
        },
      });
      return;
    }
    if (exception instanceof BadRequestException) {
      this.reply(host, HttpStatus.BAD_REQUEST, {
        error: {
          code: 'validation_error',
          message: 'Há campos inválidos.',
          fields: fieldsOf(exception),
        },
      });
      return;
    }
    if (exception instanceof UnauthenticatedException) {
      this.reply(host, HttpStatus.UNAUTHORIZED, {
        error: {
          code: 'unauthenticated',
          message: UNAUTHENTICATED_MESSAGE,
        },
      });
      return;
    }
    if (exception instanceof ResourceNotFoundException) {
      this.reply(host, HttpStatus.NOT_FOUND, {
        error: {
          code: 'not_found',
          message: exception.message,
        },
      });
      return;
    }
    if (exception instanceof RegistrationExistsException) {
      this.reply(host, HttpStatus.CONFLICT, {
        error: {
          code: 'registration_exists',
          message: REGISTRATION_EXISTS_MESSAGE,
        },
      });
      return;
    }
    if (exception instanceof CnpjConflictException) {
      this.reply(host, HttpStatus.CONFLICT, {
        error: {
          code: 'cnpj_conflict',
          message: CNPJ_CONFLICT_MESSAGE,
          fields: [{ name: 'company.cnpj', message: CNPJ_CONFLICT_MESSAGE }],
        },
      });
      return;
    }
    if (exception instanceof CpfConflictException) {
      this.reply(host, HttpStatus.CONFLICT, {
        error: {
          code: 'cpf_conflict',
          message: CPF_CONFLICT_MESSAGE,
          fields: [
            {
              name: 'legal_representative.cpf',
              message: CPF_CONFLICT_MESSAGE,
            },
          ],
        },
      });
      return;
    }
    if (exception instanceof IdentifierConflictException) {
      this.reply(host, HttpStatus.CONFLICT, {
        error: {
          code: 'identifier_conflict',
          message: IDENTIFIER_CONFLICT_MESSAGE,
          fields: [
            { name: 'company.cnpj', message: IDENTIFIER_CONFLICT_MESSAGE },
            {
              name: 'legal_representative.cpf',
              message: IDENTIFIER_CONFLICT_MESSAGE,
            },
          ],
        },
      });
      return;
    }
    if (exception instanceof PersistFailedException) {
      this.reply(host, HttpStatus.INTERNAL_SERVER_ERROR, {
        error: {
          code: 'persist_failed',
          message: PERSIST_FAILED_MESSAGE,
        },
      });
      return;
    }
    if (exception instanceof EmailSendFailedException) {
      this.reply(host, HttpStatus.INTERNAL_SERVER_ERROR, {
        error: {
          code: 'email_send_failed',
          message: EMAIL_SEND_FAILED_MESSAGE,
        },
      });
      return;
    }
    super.catch(exception, host);
  }

  private reply(
    host: ArgumentsHost,
    status: number,
    body: ErrorEnvelope,
  ): void {
    const response = host.switchToHttp().getResponse<HttpReply>();
    response.status(status).json(body);
  }
}

const UNAUTHENTICATED_MESSAGE = 'Sessão ausente ou expirada.';
const REGISTRATION_EXISTS_MESSAGE = 'Este usuário já possui um cadastro.';
const CNPJ_CONFLICT_MESSAGE = 'Este CNPJ já está vinculado a outro cadastro.';
const CPF_CONFLICT_MESSAGE = 'Este CPF já está vinculado a outro cadastro.';
const IDENTIFIER_CONFLICT_MESSAGE =
  'CNPJ e CPF já estão vinculados a outro cadastro.';
const PERSIST_FAILED_MESSAGE = 'Não foi possível salvar o cadastro.';
const EMAIL_SEND_FAILED_MESSAGE = 'Não foi possível enviar o cadastro.';

export class UnauthenticatedException extends Error {
  constructor() {
    super(UNAUTHENTICATED_MESSAGE);
    this.name = 'UnauthenticatedException';
  }
}

export class ResourceNotFoundException extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ResourceNotFoundException';
  }
}

export class RegistrationExistsException extends Error {
  constructor() {
    super(REGISTRATION_EXISTS_MESSAGE);
    this.name = 'RegistrationExistsException';
  }
}

export class CnpjConflictException extends Error {
  constructor() {
    super(CNPJ_CONFLICT_MESSAGE);
    this.name = 'CnpjConflictException';
  }
}

export class CpfConflictException extends Error {
  constructor() {
    super(CPF_CONFLICT_MESSAGE);
    this.name = 'CpfConflictException';
  }
}

export class IdentifierConflictException extends Error {
  constructor() {
    super(IDENTIFIER_CONFLICT_MESSAGE);
    this.name = 'IdentifierConflictException';
  }
}

export class PersistFailedException extends Error {
  constructor() {
    super(PERSIST_FAILED_MESSAGE);
    this.name = 'PersistFailedException';
  }
}

export class EmailSendFailedException extends Error {
  constructor() {
    super(EMAIL_SEND_FAILED_MESSAGE);
    this.name = 'EmailSendFailedException';
  }
}

export function loginValidationException(
  issues: readonly SchemaIssue[],
): BadRequestException {
  return new BadRequestException({ fields: contractFields(issues) });
}

function fieldsOf(exception: BadRequestException): ContractField[] {
  const body = exception.getResponse();
  if (typeof body !== 'object' || body === null || !('fields' in body)) {
    return [];
  }
  if (!Array.isArray(body.fields)) {
    return [];
  }
  return body.fields.filter(isContractField);
}

function contractFields(issues: readonly SchemaIssue[]): ContractField[] {
  return issues.flatMap((issue) => {
    const name = pathName(issue.path);
    if (name) {
      return [{ name, message: issue.message }];
    }
    const keys = unrecognizedKeys(issue);
    if (keys.length > 0) {
      return keys.map((key) => ({ name: key, message: issue.message }));
    }
    return [{ name: 'body', message: issue.message }];
  });
}

function pathName(path: SchemaIssue['path']): string {
  if (!path || path.length === 0) {
    return '';
  }
  return path
    .map((segment) => {
      if (typeof segment === 'object' && segment !== null && 'key' in segment) {
        return String(segment.key);
      }
      return String(segment);
    })
    .join('.');
}

function unrecognizedKeys(issue: SchemaIssue): string[] {
  if (!('keys' in issue) || !Array.isArray(issue.keys)) {
    return [];
  }
  return issue.keys.filter((key): key is string => typeof key === 'string');
}

function isContractField(value: unknown): value is ContractField {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  if (!('name' in value) || !('message' in value)) {
    return false;
  }
  return typeof value.name === 'string' && typeof value.message === 'string';
}
