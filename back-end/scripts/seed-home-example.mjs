import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { PasswordHasher } from '@nestjs/authentication';
import pg from 'pg';

const DATABASE_URL =
  process.env.DATABASE_URL ??
  'postgresql://confere:confere@localhost:5432/confere_login_prova';
const NEST_PID = Number(process.env.NEST_PID ?? '25760');
const EMAIL = 'convidado@exemplo.com';
const PASSWORD = 'senha-exemplo';
const RECORDED_AT = '2026-11-20T18:00:00.000Z';
const TRUTH_DECLARED_AT = '2026-11-20T18:05:00.000Z';
const PHOTO = '11111111-2222-4333-8444-555555555551';
const CNPJ = '11111111-2222-4333-8444-555555555552';
const ADDR = '11111111-2222-4333-8444-555555555553';
const RG = '11111111-2222-4333-8444-555555555554';
const BANK = '11111111-2222-4333-8444-555555555555';

const FILES = [
  { id: PHOTO, mime: 'image/jpeg', name: 'foto-maria.jpg', size: 1200 },
  { id: CNPJ, mime: 'application/pdf', name: 'cartao-cnpj.pdf', size: 2400 },
  { id: ADDR, mime: 'application/pdf', name: 'comprovante-endereco.pdf', size: 1800 },
  { id: RG, mime: 'image/png', name: 'identidade.png', size: 900 },
  { id: BANK, mime: 'image/jpeg', name: 'comprovante-bancario.jpg', size: 1500 },
];

const pool = new pg.Pool({ connectionString: DATABASE_URL });
const hasher = new PasswordHasher({ logN: 10 });
const passwordHash = await hasher.hash(PASSWORD);
const binDir = path.join(os.tmpdir(), 'confere-registration', String(NEST_PID));
await mkdir(binDir, { recursive: true });

await pool.query('TRUNCATE TABLE users RESTART IDENTITY CASCADE');

const user = await pool.query(
  'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id',
  [EMAIL, passwordHash],
);
const userId = user.rows[0].id;

for (const file of FILES) {
  const storageKey = randomUUID();
  await writeFile(
    path.join(binDir, storageKey),
    Buffer.alloc(file.size, file.id === CNPJ ? 9 : 1),
  );
  await pool.query(
    `INSERT INTO files (
       id, storage_key, mime_type, size_bytes, original_filename,
       created_at, updated_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $6)`,
    [file.id, storageKey, file.mime, file.size, file.name, RECORDED_AT],
  );
}

const reg = await pool.query(
  `INSERT INTO registrations (user_id, truth_declared_at, created_at, updated_at)
   VALUES ($1, $2, $3, $2)
   RETURNING id`,
  [userId, TRUTH_DECLARED_AT, RECORDED_AT],
);
const registrationId = reg.rows[0].id;

await pool.query(
  `INSERT INTO company_profiles (
     registration_id, cnpj, legal_name, trade_name, opening_date,
     email, phone, website, created_at, updated_at
   ) VALUES (
     $1, '11222333000181', 'Padaria Exemplo Ltda', 'Padaria Exemplo',
     '2014-05-12', 'contato@padariaexemplo.com.br', '11987654321',
     'https://padariaexemplo.com.br', $2, $2
   )`,
  [registrationId, RECORDED_AT],
);
await pool.query(
  `INSERT INTO company_addresses (
     registration_id, postal_code, street, neighborhood, city, uf,
     complement, created_at, updated_at
   ) VALUES (
     $1, '01310100', 'Avenida Paulista', 'Bela Vista', 'São Paulo', 'SP',
     'Sala 12', $2, $2
   )`,
  [registrationId, RECORDED_AT],
);
await pool.query(
  `INSERT INTO legal_representatives (
     registration_id, photo_file_id, full_name, cpf, rg, birth_date, role,
     created_at, updated_at
   ) VALUES (
     $1, $2, 'Maria Souza', '52998224725', '123456789 SSP/SP', '1986-09-03',
     'Sócia-administradora', $3, $3
   )`,
  [registrationId, PHOTO, RECORDED_AT],
);
await pool.query(
  `INSERT INTO bank_accounts (
     registration_id, bank_name, agency, account_number, account_type,
     pix_key_type, pix_key, created_at, updated_at
   ) VALUES (
     $1, 'Banco do Brasil', '1234-5', '123456-7', 'checking',
     'email', 'contato@padariaexemplo.com.br', $2, $2
   )`,
  [registrationId, RECORDED_AT],
);
await pool.query(
  `INSERT INTO registration_documents (
     registration_id, document_type, file_id, created_at, updated_at
   ) VALUES
     ($1, 'cnpj_card', $2, $6, $6),
     ($1, 'company_address_proof', $3, $6, $6),
     ($1, 'legal_rep_id', $4, $6, $6),
     ($1, 'bank_proof', $5, $6, $6)`,
  [registrationId, CNPJ, ADDR, RG, BANK, RECORDED_AT],
);

const counts = await pool.query(`
  SELECT
    (SELECT COUNT(*)::int FROM users) AS users,
    (SELECT COUNT(*)::int FROM registrations) AS registrations,
    (SELECT COUNT(*)::int FROM company_profiles) AS company_profiles,
    (SELECT COUNT(*)::int FROM files) AS files,
    (SELECT COUNT(*)::int FROM registration_documents) AS documents,
    (SELECT COUNT(*)::int FROM email_sends) AS email_sends
`);

console.log(
  JSON.stringify(
    {
      email: EMAIL,
      password: PASSWORD,
      userId,
      registrationId,
      binDir,
      counts: counts.rows[0],
    },
    null,
    2,
  ),
);
await pool.end();
