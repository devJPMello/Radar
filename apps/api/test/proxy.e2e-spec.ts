import './helpers/behind-proxy';

import { createTestApp, registerUser, type TestApp } from './helpers/app';

describe('API atrás de um proxy', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
    await t.reset();
  });
  afterAll(() => t.close());

  const clientIp = async (forwardedFor: string) => {
    const response = await t
      .http()
      .get('/health/client-ip')
      .set('X-Forwarded-For', forwardedFor)
      .expect(200);
    return (response.body as { ip: string }).ip;
  };

  const attempt = (forwardedFor: string) =>
    t
      .http()
      .post('/auth/login')
      .set('X-Forwarded-For', forwardedFor)
      .send({ email: 'a@example.com', password: 'x' });

  it('usa o endereço anotado pelo proxy de confiança', async () => {
    await expect(clientIp('203.0.113.7')).resolves.toBe('203.0.113.7');
  });

  it('ignora o que o próprio cliente escreveu no cabeçalho', async () => {
    await expect(clientIp('198.51.100.9, 203.0.113.7')).resolves.toBe('203.0.113.7');
  });

  it('conta as tentativas de cada visitante em separado', async () => {
    for (let i = 0; i < 3; i += 1) await attempt('203.0.113.1').expect(401);
    await attempt('203.0.113.1').expect(429);

    await attempt('203.0.113.2').expect(401);
  });

  it('não deixa forjar o cabeçalho para escapar do limite', async () => {
    for (let i = 0; i < 3; i += 1) await attempt(`198.51.100.${i}, 203.0.113.3`).expect(401);

    await attempt('198.51.100.99, 203.0.113.3').expect(429);
  });

  it('limita o cookie de sessão ao caminho que o navegador vê', async () => {
    await registerUser(t, 'proxy@example.com');
    const response = await t
      .http()
      .post('/auth/login')
      .set('X-Forwarded-For', '203.0.113.4')
      .send({ email: 'proxy@example.com', password: 'senha-bem-grande' })
      .expect(200);

    expect(response.headers['set-cookie']?.[0]).toContain('Path=/api/auth;');
  });
});
