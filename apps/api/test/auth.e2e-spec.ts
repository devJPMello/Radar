import type { AuthResponse } from '@radar/shared';

import { createTestApp, registerUser, type TestApp } from './helpers/app';

const credentials = { email: 'pessoa@example.com', password: 'senha-bem-grande' };

describe('autenticação', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(() => t.reset());
  afterAll(() => t.close());

  const loginWithBody = async () => {
    const response = await t
      .http()
      .post('/auth/login')
      .set('x-token-transport', 'body')
      .send(credentials)
      .expect(200);
    return response.body as Required<AuthResponse>;
  };

  const refreshWithBody = (refreshToken: string) =>
    t.http().post('/auth/refresh').send({ refreshToken });

  const cookieOf = (headers: Record<string, unknown>): string =>
    (headers['set-cookie'] as string[])[0]!;

  describe('cadastro e login', () => {
    it('cria a conta sem expor o hash da senha', async () => {
      const response = await t
        .http()
        .post('/auth/register')
        .send({ name: 'Pessoa', ...credentials })
        .expect(201);

      expect(response.body.user).toEqual({
        id: expect.any(String) as string,
        name: 'Pessoa',
        email: credentials.email,
        role: 'USER',
      });
      expect(JSON.stringify(response.body)).not.toContain('argon2');
    });

    it('recusa e-mail repetido, mesmo com outra caixa', async () => {
      await registerUser(t);

      const response = await t
        .http()
        .post('/auth/register')
        .send({ name: 'Outra', ...credentials, email: 'PESSOA@example.com' })
        .expect(409);

      expect(response.body.code).toBe('EMAIL_ALREADY_REGISTERED');
    });

    it('descreve os campos inválidos', async () => {
      const response = await t
        .http()
        .post('/auth/register')
        .send({ name: 'P', email: 'x', password: 'curta' })
        .expect(400);

      expect(response.body.code).toBe('VALIDATION_FAILED');
      expect(response.body.details.map((d: { path: string }) => d.path)).toEqual([
        'name',
        'email',
        'password',
      ]);
      expect(response.body.requestId).toEqual(expect.any(String));
    });

    it.each([
      ['a senha está errada', { ...credentials, password: 'senha-errada' }],
      ['o e-mail não existe', { ...credentials, email: 'ninguem@example.com' }],
    ])('responde da mesma forma quando %s', async (_name, body) => {
      await registerUser(t);

      const response = await t.http().post('/auth/login').send(body).expect(401);
      expect(response.body.code).toBe('INVALID_CREDENTIALS');
    });
  });

  describe('rotas protegidas', () => {
    it('exigem um access token válido', async () => {
      await t.http().get('/auth/me').expect(401);
      await t.http().get('/profile').set('Authorization', 'Bearer inválido').expect(401);

      const { auth } = await registerUser(t);
      const response = await t.http().get('/auth/me').set(auth).expect(200);
      expect(response.body.email).toBe(credentials.email);
    });
  });

  describe('refresh token', () => {
    beforeEach(async () => {
      await registerUser(t);
    });

    it('é trocado a cada uso', async () => {
      const first = await loginWithBody();
      const second = await refreshWithBody(first.refreshToken).expect(200);

      expect(second.body.refreshToken).not.toBe(first.refreshToken);
      await t
        .http()
        .get('/auth/me')
        .set('Authorization', `Bearer ${second.body.accessToken as string}`)
        .expect(200);
    });

    it('quando reutilizado, derruba toda a sessão', async () => {
      const first = await loginWithBody();
      const second = await refreshWithBody(first.refreshToken).expect(200);

      await refreshWithBody(first.refreshToken).expect(401);
      await refreshWithBody(second.body.refreshToken as string).expect(401);
    });

    it('permite apenas uma de duas trocas simultâneas', async () => {
      const { refreshToken } = await loginWithBody();

      const responses = await Promise.all([
        refreshWithBody(refreshToken),
        refreshWithBody(refreshToken),
      ]);

      expect(responses.map((r) => r.status).sort()).toEqual([200, 401]);
      // A disputa conta como reuso: nem o token que venceu continua valendo.
      const winner = responses.find((r) => r.status === 200)!;
      await refreshWithBody(winner.body.refreshToken as string).expect(401);
    });

    it('não sobrevive à expiração', async () => {
      const { refreshToken } = await loginWithBody();
      await t.prisma.refreshToken.updateMany({ data: { expiresAt: new Date(0) } });

      await refreshWithBody(refreshToken).expect(401);
    });

    it('deixa de valer depois do logout', async () => {
      const { refreshToken } = await loginWithBody();

      await t.http().post('/auth/logout').send({ refreshToken }).expect(204);
      await refreshWithBody(refreshToken).expect(401);
    });

    it('é guardado apenas como hash', async () => {
      const { refreshToken } = await loginWithBody();
      const stored = await t.prisma.refreshToken.findMany();

      expect(stored.map((row) => row.tokenHash)).not.toContain(refreshToken);
    });
  });

  describe('sessão por cookie (web)', () => {
    beforeEach(async () => {
      await registerUser(t);
    });

    const login = () => t.http().post('/auth/login').send(credentials).expect(200);

    it('entrega o token só em um cookie inacessível ao JavaScript', async () => {
      const response = await login();
      const cookie = cookieOf(response.headers);

      expect(response.body.refreshToken).toBeUndefined();
      expect(cookie).toMatch(/^radar_refresh=/);
      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('SameSite=Strict');
      expect(cookie).toContain('Path=/auth');
    });

    it('renova pelo cookie sem nunca devolver o token no corpo', async () => {
      const cookie = cookieOf((await login()).headers);

      const response = await t
        .http()
        .post('/auth/refresh')
        .set('Cookie', cookie)
        .set('Origin', 'http://localhost:5173')
        .set('x-token-transport', 'body')
        .expect(200);

      expect(response.body.refreshToken).toBeUndefined();
      expect(cookieOf(response.headers)).not.toBe(cookie);
    });

    it.each(['/auth/refresh', '/auth/logout'])('bloqueia %s vindo de outra origem', async (url) => {
      const cookie = cookieOf((await login()).headers);

      await t
        .http()
        .post(url)
        .set('Cookie', cookie)
        .set('Origin', 'https://site-malicioso.example')
        .expect(403);
    });

    it('apaga o cookie no logout', async () => {
      const cookie = cookieOf((await login()).headers);

      const response = await t.http().post('/auth/logout').set('Cookie', cookie).expect(204);

      expect(cookieOf(response.headers)).toContain('Expires=Thu, 01 Jan 1970');
      await t.http().post('/auth/refresh').set('Cookie', cookie).expect(401);
    });
  });
});
