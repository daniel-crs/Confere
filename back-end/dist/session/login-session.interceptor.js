var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { HttpStatus, Injectable, } from '@nestjs/common';
import { HTTP_CODE_METADATA } from '@nestjs/common/constants';
import { Pool } from 'pg';
import { from, mergeMap } from 'rxjs';
import { rememberIssuedSession } from './issued-session.js';
const PROOF_DATABASE_URL = 'postgres://confere:confere@localhost:5432/confere_login_prova';
const USER_ID_BY_EMAIL_SQL = `
  SELECT id
  FROM users
  WHERE email = $1
`;
const LOGIN_PATH = '/v1/auth/login';
let LoginSessionInterceptor = class LoginSessionInterceptor {
    pool;
    intercept(context, next) {
        const request = context.switchToHttp().getRequest();
        if (!isLoginPost(request)) {
            return next.handle();
        }
        return next
            .handle()
            .pipe(mergeMap((body) => from(this.keepHandlerBody(context, request, body))));
    }
    async onModuleDestroy() {
        const pool = this.pool;
        this.pool = undefined;
        await pool?.end();
    }
    async keepHandlerBody(context, request, body) {
        try {
            if (isOk(context)) {
                await this.rememberLogin(request, body);
            }
        }
        catch {
        }
        return body;
    }
    async rememberLogin(request, body) {
        const token = tokenOf(body);
        const email = emailOf(request.body);
        if (!token || !email) {
            return;
        }
        const userId = await this.findUserId(email);
        if (!userId) {
            return;
        }
        rememberIssuedSession(token, userId);
    }
    async findUserId(email) {
        const result = await this.connection().query(USER_ID_BY_EMAIL_SQL, [email]);
        const userId = result.rows[0]?.id;
        if (typeof userId !== 'string' || userId === '') {
            return undefined;
        }
        return userId;
    }
    connection() {
        this.pool ??= new Pool({
            connectionString: process.env.DATABASE_URL || PROOF_DATABASE_URL,
        });
        return this.pool;
    }
};
LoginSessionInterceptor = __decorate([
    Injectable()
], LoginSessionInterceptor);
export { LoginSessionInterceptor };
function isLoginPost(request) {
    return request.method === 'POST' && requestPath(request) === LOGIN_PATH;
}
function requestPath(request) {
    const raw = request.path ?? request.url ?? '';
    const pathname = raw.split('?')[0] ?? '';
    if (pathname.length > 1 && pathname.endsWith('/')) {
        return pathname.slice(0, -1);
    }
    return pathname;
}
function isOk(context) {
    const status = Reflect.getMetadata(HTTP_CODE_METADATA, context.getHandler());
    return status === HttpStatus.OK;
}
function emailOf(body) {
    return stringProperty(body, 'email');
}
function tokenOf(body) {
    return stringProperty(body, 'token');
}
function stringProperty(body, key) {
    if (typeof body !== 'object' || body === null || !(key in body)) {
        return undefined;
    }
    const value = body[key];
    if (typeof value !== 'string' || value === '') {
        return undefined;
    }
    return value;
}
//# sourceMappingURL=login-session.interceptor.js.map