import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../app.module.js';
import { RegistrationRepository } from '../registration/registration.repository.js';
import {
  clearIssuedSessions,
  rememberIssuedSession,
} from '../session/issued-session.js';

const AVENIDA_PAULISTA = {
  postal_code: '01310100',
  street: 'Avenida Paulista',
  neighborhood: 'Bela Vista',
  city: 'São Paulo',
  uf: 'SP',
};

describe('leituras de cadastro e CEP', () => {
  let app: INestApplication<App>;
  const hasRegistration = vi.fn<(userId: string) => Promise<boolean>>();
  const findOwn = vi.fn<(userId: string) => Promise<unknown>>();
  const findOwnEmailSends = vi.fn<(userId: string) => Promise<unknown>>();

  beforeEach(async () => {
    clearIssuedSessions();
    hasRegistration.mockReset();
    findOwn.mockReset();
    findOwnEmailSends.mockReset();
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(RegistrationRepository)
      .useValue({ hasRegistration, findOwn, findOwnEmailSends })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    clearIssuedSessions();
    await app.close();
  });

  it('cenário 21: GET /v1/registrations/me sem cadastro responde 404', async () => {
    findOwn.mockResolvedValue(null);

    const response = await request(app.getHttpServer())
      .get('/v1/registrations/me')
      .set('Authorization', bearer());

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: {
        code: 'not_found',
        message: 'Cadastro não encontrado.',
      },
    });
    expect(response.body.error).not.toHaveProperty('fields');
    expect(findOwn).toHaveBeenCalledTimes(1);
    expect(findOwn).toHaveBeenCalledWith('user-1');
  });

  it('cenário 22: GET /v1/registrations/me sem sessão responde 401', async () => {
    const missing = await request(app.getHttpServer()).get(
      '/v1/registrations/me',
    );
    const invalid = await request(app.getHttpServer())
      .get('/v1/registrations/me')
      .set('Authorization', 'Bearer invalido');

    for (const response of [missing, invalid]) {
      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        error: {
          code: 'unauthenticated',
          message: 'Sessão ausente ou expirada.',
        },
      });
      expect(response.body.error).not.toHaveProperty('fields');
    }
    expect(findOwn).not.toHaveBeenCalled();
  });

  it('cenário 4: GET /v1/registrations/me/email-sends ordena do mais recente', async () => {
    findOwnEmailSends.mockResolvedValue({
      email_sends: [
        {
          id: '22222222-3333-4444-8555-666666666662',
          sent_at: '2026-11-21T15:30:00.000Z',
          recipient: 'equipe@zello.example',
        },
        {
          id: '22222222-3333-4444-8555-666666666661',
          sent_at: '2026-11-20T10:00:00.000Z',
          recipient: 'equipe@zello.example',
        },
      ],
    });
    findOwn.mockResolvedValue({
      email_send_status: {
        state: 'sent',
        last_sent_at: '2026-11-21T15:30:00.000Z',
      },
    });

    const history = await request(app.getHttpServer())
      .get('/v1/registrations/me/email-sends')
      .set('Authorization', bearer());
    const registration = await request(app.getHttpServer())
      .get('/v1/registrations/me')
      .set('Authorization', bearer());

    expect(history.status).toBe(200);
    expect(history.body.email_sends).toHaveLength(2);
    expect(history.body.email_sends[0].sent_at).toBe(
      '2026-11-21T15:30:00.000Z',
    );
    expect(history.body.email_sends[1].sent_at).toBe(
      '2026-11-20T10:00:00.000Z',
    );
    expect(registration.status).toBe(200);
    expect(registration.body.email_send_status.last_sent_at).toBe(
      '2026-11-21T15:30:00.000Z',
    );
  });

  it('cenário 11: GET do histórico sem cadastro responde 404', async () => {
    findOwnEmailSends.mockResolvedValue(null);

    const response = await request(app.getHttpServer())
      .get('/v1/registrations/me/email-sends')
      .set('Authorization', bearer());

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: {
        code: 'not_found',
        message: 'Cadastro não encontrado.',
      },
    });
    expect(response.body.error).not.toHaveProperty('fields');
    expect(response.body).not.toEqual({ email_sends: [] });
  });

  it('cenário 12: GET do histórico sem sessão responde 401', async () => {
    const missing = await request(app.getHttpServer()).get(
      '/v1/registrations/me/email-sends',
    );
    const invalid = await request(app.getHttpServer())
      .get('/v1/registrations/me/email-sends')
      .set('Authorization', 'Bearer invalido');

    for (const response of [missing, invalid]) {
      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        error: {
          code: 'unauthenticated',
          message: 'Sessão ausente ou expirada.',
        },
      });
      expect(response.body.error).not.toHaveProperty('fields');
    }
    expect(findOwnEmailSends).not.toHaveBeenCalled();
  });

  it('com cadastro e sem envios responde 200 com lista vazia', async () => {
    findOwnEmailSends.mockResolvedValue({ email_sends: [] });

    const response = await request(app.getHttpServer())
      .get('/v1/registrations/me/email-sends')
      .set('Authorization', bearer());

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ email_sends: [] });
  });

  it('cenário 23: GET do CEP 01310100 responde os cinco campos', async () => {
    const response = await request(app.getHttpServer())
      .get('/v1/postal-codes/01310100')
      .set('Authorization', bearer());

    expect(response.status).toBe(200);
    expect(response.body).toEqual(AVENIDA_PAULISTA);
    expect(JSON.stringify(response.body)).not.toMatch(
      /complement|password_hash|storage_key|"password"/,
    );
    expect(hasRegistration).not.toHaveBeenCalled();
  });

  it('cenário 23: CEP com cadastro já existente não consulta registrations', async () => {
    hasRegistration.mockResolvedValue(true);

    const response = await request(app.getHttpServer())
      .get('/v1/postal-codes/01310100')
      .set('Authorization', bearer());

    expect(response.status).toBe(200);
    expect(response.body).toEqual(AVENIDA_PAULISTA);
    expect(hasRegistration).not.toHaveBeenCalled();
  });

  it('cenário 24: CEP sem retorno, path inválido ou sem sessão', async () => {
    const missing = await request(app.getHttpServer())
      .get('/v1/postal-codes/00000000')
      .set('Authorization', bearer());
    const hyphen = await request(app.getHttpServer())
      .get('/v1/postal-codes/01310-100')
      .set('Authorization', bearer());
    const short = await request(app.getHttpServer())
      .get('/v1/postal-codes/123')
      .set('Authorization', bearer());
    const anonymous = await request(app.getHttpServer()).get(
      '/v1/postal-codes/01310100',
    );
    const invalidWithoutSession = await request(app.getHttpServer()).get(
      '/v1/postal-codes/123',
    );

    expect(missing.status).toBe(404);
    expect(missing.body).toEqual({
      error: {
        code: 'not_found',
        message: 'CEP não encontrado.',
      },
    });
    expect(missing.body.error).not.toHaveProperty('fields');

    for (const response of [hyphen, short]) {
      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        error: {
          code: 'validation_error',
          message: 'Há campos inválidos.',
          fields: [{ name: 'postal_code', message: 'CEP inválido.' }],
        },
      });
    }

    expect(anonymous.status).toBe(401);
    expect(anonymous.body).toEqual({
      error: {
        code: 'unauthenticated',
        message: 'Sessão ausente ou expirada.',
      },
    });
    expect(anonymous.body.error).not.toHaveProperty('fields');
    expect(invalidWithoutSession.status).toBe(401);
    expect(invalidWithoutSession.body.error.code).toBe('unauthenticated');
    expect(hasRegistration).not.toHaveBeenCalled();
  });
});

function bearer(): string {
  rememberIssuedSession('token-da-conta', 'user-1');
  return 'Bearer token-da-conta';
}
