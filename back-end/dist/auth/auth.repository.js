var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Injectable } from '@nestjs/common';
import { Pool } from 'pg';
const PROOF_DATABASE_URL = 'postgres://confere:confere@localhost:5432/confere_login_prova';
const LOGIN_ACCOUNT_SQL = `
  SELECT users.password_hash,
         EXISTS (
           SELECT 1
           FROM registrations
           WHERE registrations.user_id = users.id
         ) AS has_registration
  FROM users
  WHERE users.email = $1
`;
let AuthRepository = class AuthRepository {
    pool;
    async findByEmail(email) {
        const result = await this.connection().query(LOGIN_ACCOUNT_SQL, [email]);
        const row = result.rows[0];
        if (!row) {
            return undefined;
        }
        return {
            passwordHash: row.password_hash,
            hasRegistration: row.has_registration === true,
        };
    }
    async onModuleDestroy() {
        const pool = this.pool;
        this.pool = undefined;
        await pool?.end();
    }
    connection() {
        this.pool ??= new Pool({
            connectionString: process.env.DATABASE_URL || PROOF_DATABASE_URL,
        });
        return this.pool;
    }
};
AuthRepository = __decorate([
    Injectable()
], AuthRepository);
export { AuthRepository };
//# sourceMappingURL=auth.repository.js.map