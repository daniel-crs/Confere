import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
} from '@nestjs/common';
import {
  RegistrationExistsException,
  UnauthenticatedException,
} from '../http/contract-exception.filter.js';
import { RegistrationRepository } from './registration.repository.js';

type SessionRequest = {
  sessionUserId?: string;
};

@Injectable()
export class RegistrationExistsGuard implements CanActivate {
  constructor(private readonly registrations: RegistrationRepository) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<SessionRequest>();
    if (!request.sessionUserId) {
      throw new UnauthenticatedException();
    }
    const exists = await this.registrations.hasRegistration(
      request.sessionUserId,
    );
    if (exists) {
      throw new RegistrationExistsException();
    }
    return true;
  }
}
