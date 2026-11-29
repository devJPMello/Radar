import { createTestApp, type TestApp } from './helpers/app';

describe('GET /health', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  it('responde ok quando o banco está acessível, sem autenticação', async () => {
    await t.http().get('/health').expect(200, { status: 'ok' });
  });
});
