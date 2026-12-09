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