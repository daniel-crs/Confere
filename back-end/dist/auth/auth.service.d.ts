import { PasswordHasher } from '@nestjs/authentication';
import { AuthRepository } from './auth.repository.js';
import type { LoginBody } from './login.schema.js';
export type LoginResponse = {
    token: string;
    has_registration: boolean;
};
export declare class AuthService {
    private readonly accounts;
    private readonly passwordHasher;
    constructor(accounts: AuthRepository, passwordHasher: PasswordHasher);
    login(credentials: LoginBody): Promise<LoginResponse>;
}
