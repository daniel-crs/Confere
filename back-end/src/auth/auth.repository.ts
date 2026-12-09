import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool } from 'pg';

const PROOF_DATABASE_URL =
  'postgres://confere:confere@localhost:5432/confere_login_prova';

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

type LoginAccountRow = {
  password_hash: string;
  has_registration: boolean;
};

export type LoginAccount = {
  passwordHash: string;
  hasRegistration: boolean;
};

@Injectable()
export class AuthRepository implements OnModuleDestroy {
  private pool: Pool | undefined;

  async findByEmail(email: string): Promise<LoginAccount | undefined> {
    const result = await this.connection().query<LoginAccountRow>(
      LOGIN_ACCOUNT_SQL,
      [email],
    );
    const row = result.rows[0];
    if (!row) {
      return undefined;
    }
    return {
      passwordHash: row.password_hash,
      hasRegistration: row.has_registration === true,
    };
  }

  async onModuleDestroy(): Promise<void> {
    const pool = this.pool;
    this.pool = undefined;
    await pool?.end();
  }

  private connection(): Pool {
    this.pool ??= new Pool({
      connectionString: process.env.DATABASE_URL || PROOF_DATABASE_URL,
    });
    return this.pool;
  }
}
