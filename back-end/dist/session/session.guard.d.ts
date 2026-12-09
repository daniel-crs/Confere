import { type CanActivate, type ExecutionContext } from '@nestjs/common';
export declare class SessionGuard implements CanActivate {
    canActivate(context: ExecutionContext): boolean;
}
