import { ArgumentsHost, BadRequestException } from '@nestjs/common';
import { BaseExceptionFilter, HttpAdapterHost } from '@nestjs/core';
type SchemaIssue = {
    message: string;
    path?: ReadonlyArray<PropertyKey | {
        key: PropertyKey;
    }>;
};
export type ContractField = {
    name: string;
    message: string;
};
export declare class ContractExceptionFilter extends BaseExceptionFilter {
    constructor(httpAdapterHost: HttpAdapterHost);
    catch(exception: unknown, host: ArgumentsHost): void;
    private reply;
}
export declare class UnauthenticatedException extends Error {
    constructor();
}
export declare class ResourceNotFoundException extends Error {
    constructor(message: string);
}
export declare class RegistrationExistsException extends Error {
    constructor();
}
export declare class CnpjConflictException extends Error {
    constructor();
}
export declare class CpfConflictException extends Error {
    constructor();
}
export declare class IdentifierConflictException extends Error {
    constructor();
}
export declare class PersistFailedException extends Error {
    constructor();
}
export declare function loginValidationException(issues: readonly SchemaIssue[]): BadRequestException;
export {};
