var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Injectable, } from '@nestjs/common';
import { UnauthenticatedException } from '../http/contract-exception.filter.js';
import { userIdForIssuedToken } from './issued-session.js';
let SessionGuard = class SessionGuard {
    canActivate(context) {
        const request = context.switchToHttp().getRequest();
        const token = bearerToken(request.headers?.authorization);
        const userId = token ? userIdForIssuedToken(token) : undefined;
        if (!userId) {
            throw new UnauthenticatedException();
        }
        request.sessionUserId = userId;
        return true;
    }
};
SessionGuard = __decorate([
    Injectable()
], SessionGuard);
export { SessionGuard };
function bearerToken(authorization) {
    if (typeof authorization !== 'string') {
        return undefined;
    }
    const match = /^Bearer ([^\s]+)$/.exec(authorization);
    return match?.[1];
}
//# sourceMappingURL=session.guard.js.map