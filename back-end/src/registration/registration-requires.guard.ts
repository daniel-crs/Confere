import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
} from '@nestjs/common';
import {
  ResourceNotFoundException,
  UnauthenticatedException,
} from '../http/contract-exception.filter.js';
import { RegistrationRepository } from './registration.repository.js';

const REGISTRATION_NOT_FOUND = 'Cadastro não encontrado.';

type SessionRequest = {
  sessionUserId?: string;
};

@Injectable()
export class RegistrationRequiresGuard implements CanActivate {
  constructor(private readonly registrations: RegistrationRepository) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<SessionRequest>();
    if (!request.sessionUserId) {
      throw new UnauthenticatedException();
    }
    const exists = await this.registrations.hasRegistration(
      request.sessionUserId,
    );
    if (!exists) {
      throw new ResourceNotFoundException(REGISTRATION_NOT_FOUND);
    }
    return true;
  }
}
