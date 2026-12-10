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

  beforeEach(async () => {
    clearIssuedSessions();
    hasRegistration.mockReset();
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(RegistrationRepository)
      .useValue({ hasRegistration })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    clearIssuedSessions();
    await app.close();
  });

  it('cenário 21: GET /v1/registrations/me sem cadastro responde 404', async () => {
    hasRegistration.mockResolvedValue(false);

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
    expect(hasRegistration).toHaveBeenCalledTimes(1);
    expect(hasRegistration).toHaveBeenCalledWith('user-1');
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
    expect(hasRegistration).not.toHaveBeenCalled();
  });

  it('não serializa o cadastro quando a linha existe', async () => {
    hasRegistration.mockResolvedValue(true);

    const response = await request(app.getHttpServer())
      .get('/v1/registrations/me')
      .set('Authorization', bearer());

    expect(response.status).toBe(200);
    expect(response.text).toBe('');
    expect(response.body).toEqual({});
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
