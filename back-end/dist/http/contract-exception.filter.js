var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { BadRequestException, Catch, HttpStatus, Injectable, UnauthorizedException, } from '@nestjs/common';
import { BaseExceptionFilter, HttpAdapterHost } from '@nestjs/core';
let ContractExceptionFilter = class ContractExceptionFilter extends BaseExceptionFilter {
    constructor(httpAdapterHost) {
        super(httpAdapterHost.httpAdapter);
    }
    catch(exception, host) {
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
        super.catch(exception, host);
    }
    reply(host, status, body) {
        const response = host.switchToHttp().getResponse();
        response.status(status).json(body);
    }
};
ContractExceptionFilter = __decorate([
    Catch(),
    Injectable(),
    __metadata("design:paramtypes", [HttpAdapterHost])
], ContractExceptionFilter);
export { ContractExceptionFilter };
const UNAUTHENTICATED_MESSAGE = 'Sessão ausente ou expirada.';
const REGISTRATION_EXISTS_MESSAGE = 'Este usuário já possui um cadastro.';
const CNPJ_CONFLICT_MESSAGE = 'Este CNPJ já está vinculado a outro cadastro.';
const CPF_CONFLICT_MESSAGE = 'Este CPF já está vinculado a outro cadastro.';
const IDENTIFIER_CONFLICT_MESSAGE = 'CNPJ e CPF já estão vinculados a outro cadastro.';
const PERSIST_FAILED_MESSAGE = 'Não foi possível salvar o cadastro.';
export class UnauthenticatedException extends Error {
    constructor() {
        super(UNAUTHENTICATED_MESSAGE);
        this.name = 'UnauthenticatedException';
    }
}
export class ResourceNotFoundException extends Error {
    constructor(message) {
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
export function loginValidationException(issues) {
    return new BadRequestException({ fields: contractFields(issues) });
}
function fieldsOf(exception) {
    const body = exception.getResponse();
    if (typeof body !== 'object' || body === null || !('fields' in body)) {
        return [];
    }
    if (!Array.isArray(body.fields)) {
        return [];
    }
    return body.fields.filter(isContractField);
}
function contractFields(issues) {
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
function pathName(path) {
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
function unrecognizedKeys(issue) {
    if (!('keys' in issue) || !Array.isArray(issue.keys)) {
        return [];
    }
    return issue.keys.filter((key) => typeof key === 'string');
}
function isContractField(value) {
    if (typeof value !== 'object' || value === null) {
        return false;
    }
    if (!('name' in value) || !('message' in value)) {
        return false;
    }
    return typeof value.name === 'string' && typeof value.message === 'string';
}
//# sourceMappingURL=contract-exception.filter.js.map