import './helpers/low-rate-limit';

import { createTestApp, type TestApp } from './helpers/app';

describe('limite de tentativas', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
    await t.reset();
  });
  afterAll(() => t.close());

  it('bloqueia tentativas de login em excesso', async () => {
    const attempt = () =>
      t.http().post('/auth/login').send({ email: 'a@example.com', password: 'x' });

    for (let i = 0; i < 3; i += 1) await attempt().expect(401);

    const response = await attempt().expect(429);
    expect(response.body.code).toBe('TOO_MANY_REQUESTS');
  });
});
