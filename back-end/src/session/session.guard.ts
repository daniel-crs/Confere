import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
} from '@nestjs/common';
import { UnauthenticatedException } from '../http/contract-exception.filter.js';
import { userIdForIssuedToken } from './issued-session.js';

type SessionRequest = {
  headers?: {
    authorization?: unknown;
  };
  sessionUserId?: string;
};

@Injectable()
export class SessionGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<SessionRequest>();
    const token = bearerToken(request.headers?.authorization);
    const userId = token ? userIdForIssuedToken(token) : undefined;
    if (!userId) {
      throw new UnauthenticatedException();
    }
    request.sessionUserId = userId;
    return true;
  }
}

function bearerToken(authorization: unknown): string | undefined {
  if (typeof authorization !== 'string') {
    return undefined;
  }
  const match = /^Bearer ([^\s]+)$/.exec(authorization);
  return match?.[1];
}
