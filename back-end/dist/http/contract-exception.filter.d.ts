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
export declare function loginValidationException(issues: readonly SchemaIssue[]): BadRequestException;
export {};
