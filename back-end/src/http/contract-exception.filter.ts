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
