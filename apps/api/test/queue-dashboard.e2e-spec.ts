import './helpers/low-rate-limit';

import { createTestApp, registerUser, type TestApp } from './helpers/app';

const password = 'senha-bem-grande';

describe('painel de filas', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
    await t.reset();
    await registerUser(t, 'comum@example.com');
    const admin = await registerUser(t, 'admin@example.com');
    await t.prisma.user.update({ where: { id: admin.userId }, data: { role: 'ADMIN' } });
  });
  afterAll(() => t.close());

  const asAdmin = () => t.http().get('/admin/queues').auth('admin@example.com', password);

  it('pede autenticação', async () => {
    const response = await t.http().get('/admin/queues').expect(401);

    expect(response.headers['www-authenticate']).toContain('Basic');
    await t.http().get('/admin/queues/api/queues').expect(401);
  });

  it('abre para administradores e lista todas as filas', async () => {
    await asAdmin().expect(200);

    const response = await t
      .http()
      .get('/admin/queues/api/queues')
      .auth('admin@example.com', password)
      .expect(200);
    expect(response.body.queues.map((q: { name: string }) => q.name).sort()).toEqual([
      'job-deduplication',
      'job-embedding',
      'job-extraction',
      'job-normalization',
      'matching',
      'pipeline-sweep',
      'profile-embedding',
      'resume-analysis',
      'resume-extraction',
      'resume-tailoring',
      'source-collection',
    ]);
  });

  it.each([
    ['Origin', 'https://site-malicioso.example'],
    ['Sec-Fetch-Site', 'cross-site'],
  ])('bloqueia ações vindas de outro site (%s)', async (header, value) => {
    await t
      .http()
      .put('/admin/queues/api/queues/source-collection/pause')
      .auth('admin@example.com', password)
      .set(header, value)
      .expect(403);
  });

  // Por último: esgota as tentativas deste endereço.
  it('recusa contas comuns e limita as tentativas', async () => {
    const attempt = (email: string, secret: string) =>
      t.http().get('/admin/queues').auth(email, secret);

    await attempt('comum@example.com', password).expect(401);
    await attempt('admin@example.com', 'senha-errada').expect(401);
    await attempt('ninguem@example.com', password).expect(401);
    await attempt('admin@example.com', 'outra-errada').expect(429);
  });
});
