import {
  type ExecutionContext,
  HttpStatus,
  UnauthorizedException,
} from '@nestjs/common';
import { HTTP_CODE_METADATA } from '@nestjs/common/constants';
import { lastValueFrom, of, throwError } from 'rxjs';
import { UnauthenticatedException } from '../http/contract-exception.filter.js';
import {
  clearIssuedSessions,
  rememberIssuedSession,
  userIdForIssuedToken,
} from './issued-session.js';
import { LoginSessionInterceptor } from './login-session.interceptor.js';
import { SessionGuard } from './session.guard.js';

const query = vi.hoisted(() => vi.fn());
const end = vi.hoisted(() => vi.fn());

vi.mock('pg', () => ({
  Pool: class MockPool {
    query = query;
    end = end;
  },
}));

const LOGIN_BODY = {
  token: 'token-emitido',
  has_registration: false,
};

describe('sessão emitida no login', () => {
  const interceptor = new LoginSessionInterceptor();

  beforeEach(() => {
    clearIssuedSessions();
    query.mockReset();
    end.mockReset();
    end.mockResolvedValue(undefined);
  });

  afterEach(async () => {
    await interceptor.onModuleDestroy();
  });

  it('guarda token → user_id no 200 e devolve o mesmo corpo', async () => {
    query.mockResolvedValue({ rows: [{ id: 'user-1' }] });
    const body = { ...LOGIN_BODY };

    const result = await interceptLogin(interceptor, body);

    expect(result).toBe(body);
    expect(result).toEqual({
      token: 'token-emitido',
      has_registration: false,
    });
    expect(userIdForIssuedToken('token-emitido')).toBe('user-1');
    expect(query).toHaveBeenCalledWith(
      expect.stringMatching(/SELECT id\s+FROM users\s+WHERE email = \$1/),
      ['convidado@exemplo.com'],
    );
  });

  it('não altera o 200 quando a leitura do id falha', async () => {
    query.mockRejectedValue(new Error('banco indisponível'));
    const body = { ...LOGIN_BODY };

    const result = await interceptLogin(interceptor, body);

    expect(result).toBe(body);
    expect(userIdForIssuedToken('token-emitido')).toBeUndefined();
  });

  it('não grava quando o e-mail não tem usuário', async () => {
    query.mockResolvedValue({ rows: [] });

    const result = await interceptLogin(interceptor, { ...LOGIN_BODY });

    expect(result).toEqual(LOGIN_BODY);
    expect(userIdForIssuedToken('token-emitido')).toBeUndefined();
  });

  it('não consulta o banco fora do POST /v1/auth/login em 200', async () => {
    const created = await lastValueFrom(
      interceptor.intercept(
        httpContext({
          method: 'POST',
          path: '/v1/auth/login',
          status: HttpStatus.CREATED,
        }),
        { handle: () => of({ ...LOGIN_BODY }) },
      ),
    );
    const otherRoute = await lastValueFrom(
      interceptor.intercept(
        httpContext({ method: 'GET', path: '/v1/registrations/me' }),
        { handle: () => of({ ok: true }) },
      ),
    );

    expect(created).toEqual(LOGIN_BODY);
    expect(otherRoute).toEqual({ ok: true });
    expect(query).not.toHaveBeenCalled();
    expect(userIdForIssuedToken('token-emitido')).toBeUndefined();
  });

  it('deixa o erro do login seguir sem gravar sessão', async () => {
    await expect(
      lastValueFrom(
        interceptor.intercept(
          httpContext({ method: 'POST', path: '/v1/auth/login' }),
          {
            handle: () => throwError(() => new UnauthorizedException()),
          },
        ),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(query).not.toHaveBeenCalled();
  });
});

describe('SessionGuard', () => {
  const guard = new SessionGuard();

  beforeEach(() => {
    clearIssuedSessions();
  });

  it('recusa cabeçalho ausente, formato inválido e token fora do mapa', () => {
    expect(() => activate(guard, undefined)).toThrow(UnauthenticatedException);
    expect(() => activate(guard, 'Bearer invalido')).toThrow(
      UnauthenticatedException,
    );
    expect(() => activate(guard, 'Basic abc')).toThrow(
      UnauthenticatedException,
    );
    expect(() => activate(guard, 'Bearer')).toThrow(UnauthenticatedException);

    try {
      activate(guard, undefined);
    } catch (error) {
      expect(error).not.toBeInstanceOf(UnauthorizedException);
    }
  });

  it('aceita o token emitido e expõe o user_id', () => {
    rememberIssuedSession('token-emitido', 'user-1');
    const request = { headers: { authorization: 'Bearer token-emitido' } };

    expect(guard.canActivate(contextWith(request))).toBe(true);
    expect(request).toMatchObject({ sessionUserId: 'user-1' });
  });
});

function interceptLogin(
  interceptor: LoginSessionInterceptor,
  body: { token: string; has_registration: boolean },
) {
  return lastValueFrom(
    interceptor.intercept(
      httpContext({
        method: 'POST',
        path: '/v1/auth/login',
        body: {
          email: 'convidado@exemplo.com',
          password: 'senha-exemplo',
        },
        authorization: 'Bearer invalido',
      }),
      { handle: () => of(body) },
    ),
  );
}

function activate(
  guard: SessionGuard,
  authorization: string | undefined,
): boolean {
  return guard.canActivate(
    contextWith({
      headers: authorization === undefined ? {} : { authorization },
    }),
  );
}

function contextWith(request: {
  headers?: { authorization?: string };
  sessionUserId?: string;
}): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as ExecutionContext;
}

function httpContext(options: {
  method: string;
  path: string;
  body?: unknown;
  authorization?: string;
  status?: number;
}): ExecutionContext {
  function handler() {}
  if (options.status !== undefined) {
    Reflect.defineMetadata(HTTP_CODE_METADATA, options.status, handler);
  } else if (options.path === '/v1/auth/login' && options.method === 'POST') {
    Reflect.defineMetadata(HTTP_CODE_METADATA, HttpStatus.OK, handler);
  }
  const request = {
    method: options.method,
    path: options.path,
    body: options.body,
    headers: { authorization: options.authorization },
  };
  return {
    getHandler: () => handler,
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as ExecutionContext;
}
