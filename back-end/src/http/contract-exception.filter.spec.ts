import {
  ArgumentsHost,
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import {
  CnpjConflictException,
  ContractExceptionFilter,
  CpfConflictException,
  IdentifierConflictException,
  EmailSendFailedException,
  PersistFailedException,
  RegistrationExistsException,
  ResourceNotFoundException,
  UnauthenticatedException,
} from './contract-exception.filter.js';

describe('ContractExceptionFilter', () => {
  const filter = new ContractExceptionFilter({
    httpAdapter: {},
  } as HttpAdapterHost);

  it('mantém invalid_credentials no UnauthorizedException', () => {
    const response = capture(filter, new UnauthorizedException());

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: {
        code: 'invalid_credentials',
        message: 'E-mail ou senha inválidos.',
      },
    });
    expect(response.body.error).not.toHaveProperty('fields');
  });

  it('responde unauthenticated sem fields', () => {
    const exception = new UnauthenticatedException();
    const response = capture(filter, exception);

    expect(exception).not.toBeInstanceOf(UnauthorizedException);
    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: {
        code: 'unauthenticated',
        message: 'Sessão ausente ou expirada.',
      },
    });
    expect(response.body.error).not.toHaveProperty('fields');
  });

  it('usa a mensagem da exceção no not_found', () => {
    const registration = capture(
      filter,
      new ResourceNotFoundException('Cadastro não encontrado.'),
    );
    const postalCode = capture(
      filter,
      new ResourceNotFoundException('CEP não encontrado.'),
    );

    expect(registration).toEqual({
      status: 404,
      body: {
        error: {
          code: 'not_found',
          message: 'Cadastro não encontrado.',
        },
      },
    });
    expect(postalCode.body).toEqual({
      error: {
        code: 'not_found',
        message: 'CEP não encontrado.',
      },
    });
    expect(registration.body.error).not.toHaveProperty('fields');
    expect(postalCode.body.error).not.toHaveProperty('fields');
  });

  it('responde registration_exists e persist_failed sem fields', () => {
    const registration = capture(filter, new RegistrationExistsException());
    const persist = capture(filter, new PersistFailedException());

    expect(registration).toEqual({
      status: 409,
      body: {
        error: {
          code: 'registration_exists',
          message: 'Este usuário já possui um cadastro.',
        },
      },
    });
    expect(persist).toEqual({
      status: 500,
      body: {
        error: {
          code: 'persist_failed',
          message: 'Não foi possível salvar o cadastro.',
        },
      },
    });
    expect(registration.body.error).not.toHaveProperty('fields');
    expect(persist.body.error).not.toHaveProperty('fields');
  });

  it('responde email_send_failed sem fields', () => {
    const response = capture(filter, new EmailSendFailedException());

    expect(response).toEqual({
      status: 500,
      body: {
        error: {
          code: 'email_send_failed',
          message: 'Não foi possível enviar o cadastro.',
        },
      },
    });
    expect(response.body.error).not.toHaveProperty('fields');
  });

  it('aponta os campos nos conflitos de CNPJ e CPF', () => {
    const cnpj = capture(filter, new CnpjConflictException());
    const cpf = capture(filter, new CpfConflictException());
    const both = capture(filter, new IdentifierConflictException());

    expect(cnpj.status).toBe(409);
    expect(cnpj.body.error).toEqual({
      code: 'cnpj_conflict',
      message: 'Este CNPJ já está vinculado a outro cadastro.',
      fields: [
        {
          name: 'company.cnpj',
          message: 'Este CNPJ já está vinculado a outro cadastro.',
        },
      ],
    });
    expect(cpf.body.error).toEqual({
      code: 'cpf_conflict',
      message: 'Este CPF já está vinculado a outro cadastro.',
      fields: [
        {
          name: 'legal_representative.cpf',
          message: 'Este CPF já está vinculado a outro cadastro.',
        },
      ],
    });
    expect(both.body.error).toEqual({
      code: 'identifier_conflict',
      message: 'CNPJ e CPF já estão vinculados a outro cadastro.',
      fields: [
        {
          name: 'company.cnpj',
          message: 'CNPJ e CPF já estão vinculados a outro cadastro.',
        },
        {
          name: 'legal_representative.cpf',
          message: 'CNPJ e CPF já estão vinculados a outro cadastro.',
        },
      ],
    });
  });

  it('mantém validation_error com fields', () => {
    const response = capture(
      filter,
      new BadRequestException({
        fields: [{ name: 'email', message: 'E-mail inválido.' }],
      }),
    );

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: {
        code: 'validation_error',
        message: 'Há campos inválidos.',
        fields: [{ name: 'email', message: 'E-mail inválido.' }],
      },
    });
  });
});

function capture(
  filter: ContractExceptionFilter,
  exception: unknown,
): { status: number; body: ErrorBody } {
  let status = 0;
  let body: ErrorBody = { error: { code: '', message: '' } };
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({
        status(code: number) {
          status = code;
          return {
            json(payload: ErrorBody) {
              body = payload;
            },
          };
        },
      }),
    }),
  } as ArgumentsHost;
  filter.catch(exception, host);
  return { status, body };
}

type ErrorBody = {
  error: {
    code: string;
    message: string;
    fields?: { name: string; message: string }[];
  };
};
