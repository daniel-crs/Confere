import { type CallHandler, type ExecutionContext, type NestInterceptor, type OnModuleDestroy } from '@nestjs/common';
import { type Observable } from 'rxjs';
export declare class LoginSessionInterceptor implements NestInterceptor, OnModuleDestroy {
    private pool;
    intercept(context: ExecutionContext, next: CallHandler): Observable<unknown>;
    onModuleDestroy(): Promise<void>;
    private keepHandlerBody;
    private rememberLogin;
    private findUserId;
    private connection;
}
