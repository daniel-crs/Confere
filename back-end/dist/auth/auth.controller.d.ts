import { AuthService } from './auth.service.js';
import { type LoginBody } from './login.schema.js';
export declare class AuthController {
    private readonly authService;
    constructor(authService: AuthService);
    login(body: LoginBody): Promise<import("./auth.service.js").LoginResponse>;
}
