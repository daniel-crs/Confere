import {
  type CallHandler,
  type ExecutionContext,
  HttpStatus,
  Injectable,
  type NestInterceptor,
  type OnModuleDestroy,
} from '@nestjs/common';
import { HTTP_CODE_METADATA } from '@nestjs/common/constants';
import { Pool } from 'pg';
import { from, mergeMap, type Observable } from 'rxjs';
import { rememberIssuedSession } from './issued-session.js';

const PROOF_DATABASE_URL =
  'postgres://confere:confere@localhost:5432/confere_login_prova';

const USER_ID_BY_EMAIL_SQL = `
  SELECT id
  FROM users
  WHERE email = $1
`;

const LOGIN_PATH = '/v1/auth/login';

type LoginRequest = {
  method?: string;
  path?: string;
  url?: string;
  body?: unknown;
};

type UserIdRow = {
  id: string;
};

@Injectable()
export class LoginSessionInterceptor
  implements NestInterceptor, OnModuleDestroy
{
  private pool: Pool | undefined;

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<LoginRequest>();
    if (!isLoginPost(request)) {
      return next.handle();
    }
    return next
      .handle()
      .pipe(
        mergeMap((body: unknown) =>
          from(this.keepHandlerBody(context, request, body)),
        ),
      );
  }

  async onModuleDestroy(): Promise<void> {
    const pool = this.pool;
    this.pool = undefined;
    await pool?.end();
  }

  private async keepHandlerBody(
    context: ExecutionContext,
    request: LoginRequest,
    body: unknown,
  ): Promise<unknown> {
    try {
      if (isOk(context)) {
        await this.rememberLogin(request, body);
      }
    } catch {
      // Falha ao ler users.id não altera o 200 do login.
    }
    return body;
  }

  private async rememberLogin(
    request: LoginRequest,
    body: unknown,
  ): Promise<void> {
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

  private async findUserId(email: string): Promise<string | undefined> {
    const result = await this.connection().query<UserIdRow>(
      USER_ID_BY_EMAIL_SQL,
      [email],
    );
    const userId = result.rows[0]?.id;
    if (typeof userId !== 'string' || userId === '') {
      return undefined;
    }
    return userId;
  }

  private connection(): Pool {
    this.pool ??= new Pool({
      connectionString: process.env.DATABASE_URL || PROOF_DATABASE_URL,
    });
    return this.pool;
  }
}

function isLoginPost(request: LoginRequest): boolean {
  return request.method === 'POST' && requestPath(request) === LOGIN_PATH;
}

function requestPath(request: LoginRequest): string {
  const raw = request.path ?? request.url ?? '';
  const pathname = raw.split('?')[0] ?? '';
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return pathname.slice(0, -1);
  }
  return pathname;
}

function isOk(context: ExecutionContext): boolean {
  const status: unknown = Reflect.getMetadata(
    HTTP_CODE_METADATA,
    context.getHandler(),
  );
  return status === HttpStatus.OK;
}

function emailOf(body: unknown): string | undefined {
  return stringProperty(body, 'email');
}

function tokenOf(body: unknown): string | undefined {
  return stringProperty(body, 'token');
}

function stringProperty(body: unknown, key: string): string | undefined {
  if (typeof body !== 'object' || body === null || !(key in body)) {
    return undefined;
  }
  const value = (body as Record<string, unknown>)[key];
  if (typeof value !== 'string' || value === '') {
    return undefined;
  }
  return value;
}
