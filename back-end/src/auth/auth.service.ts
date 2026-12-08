import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { randomBytes } from 'node:crypto';
import { AuthRepository } from './auth.repository.js';
import type { LoginBody } from './login.schema.js';

export type LoginResponse = {
  token: string;
  has_registration: boolean;
};

@Injectable()
export class AuthService {
  constructor(
    private readonly accounts: AuthRepository,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async login(credentials: LoginBody): Promise<LoginResponse> {
    const account = await this.accounts.findByEmail(credentials.email);
    const passwordMatches = await this.passwordHasher.verify(
      credentials.password,
      account?.passwordHash,
    );
    if (!passwordMatches || !account) {
      throw new UnauthorizedException();
    }
    return {
      token: randomBytes(32).toString('hex'),
      has_registration: account.hasRegistration,
    };
  }
}
