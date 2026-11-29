import { getQueueToken } from '@nestjs/bullmq';
import type { Source } from '@radar/shared';
import type { Queue } from 'bullmq';

import { QUEUES } from '../src/queue/queue.module';
import { githubIssue, JOB_BODY, remotiveJob } from './fixtures/sources';
import { createTestApp, registerUser, type TestApp, waitFor } from './helpers/app';
import { jsonResponse } from './helpers/fake-source-http';

const FRONT = 'github:frontendbr/vagas';
const BACK = 'github:backend-br/vagas';

describe('coleta de vagas', () => {
  let t: TestApp;
  let admin: { Authorization: string };

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await t.reset();
    t.ai.isConfigured = false;
    const account = await registerUser(t, 'admin@example.com');
    await t.prisma.user.update({ where: { id: account.userId }, data: { role: 'ADMIN' } });
    const login = await t
      .http()
      .post('/auth/login')
      .send({ email: 'admin@example.com', password: 'senha-bem-grande' })
      .expect(200);
    admin = { Authorization: `Bearer ${login.body.accessToken as string}` };
    serve('frontendbr', []);
    serve('backend-br', []);
    t.sources.on('remotive.com', () => jsonResponse({ jobs: [] }));
  });
  afterAll(() => t.close());

  const serve = (organization: string, issues: unknown[]) =>
    t.sources.on(`/repos/${organization}/`, () => jsonResponse(issues));

  const source = (key: string) => t.prisma.source.findUniqueOrThrow({ where: { key } });

  /** Dispara a coleta pela API e espera o pipeline inteiro terminar. */
  const collect = async (key: string) => {
    const { id } = await source(key);
    const before = await t.prisma.ingestionRun.count({ where: { sourceId: id } });
    await t.http().post(`/sources/${id}/runs`).set(admin).expect(202);

    const [run] = await waitFor(
      () =>
        t.prisma.ingestionRun.findMany({ where: { sourceId: id }, orderBy: { startedAt: 'desc' } }),
      (runs) => runs.length > before && runs[0]!.status !== 'RUNNING',
    );
    await idle();
    return t.prisma.ingestionRun.findUniqueOrThrow({ where: { id: run!.id } });
  };

  /** Todas as publicações abertas passaram pelo pipeline. */
  const idle = () =>
    waitFor(
      async () => {
        const postings = await t.prisma.jobPosting.findMany({ where: { closedAt: null } });
        return postings.every((posting) => posting.processedHash === posting.contentHash);
      },
      (done) => done,
    );

  const jobs = () =>
    t.prisma.job.findMany({ include: { postings: true }, orderBy: { createdAt: 'asc' } });

  it('leva uma issue até uma vaga normalizada', async () => {
    serve('frontendbr', [githubIssue()]);

    const run = await collect(FRONT);

    expect(run).toMatchObject({ status: 'SUCCEEDED', fetchedCount: 1, createdCount: 1 });
    const [job] = await jobs();
    expect(job).toMatchObject({
      title: 'Desenvolvedor Back-end Júnior',
      company: 'Acme',
      normalizedTitle: 'desenvolvedor backend junior',
      normalizedCompany: 'acme',
      tags: ['Júnior', 'CLT'],
      isPublic: true,
      extractionStatus: 'PENDING',
      closedAt: null,
    });

    const list = await t.http().get('/jobs').set(admin).expect(200);
    expect(list.body.items[0].sources).toEqual([
      {
        key: FRONT,
        name: 'frontendbr/vagas (GitHub)',
        url: 'https://github.com/frontendbr/vagas/issues/1',
      },
    ]);
    expect(list.body.items[0]).not.toHaveProperty('description');
    const detail = await t.http().get(`/jobs/${job!.id}`).set(admin).expect(200);
    expect(detail.body.description).toContain('## Descrição');
  });

  it('une a mesma vaga publicada em duas fontes', async () => {
    serve('frontendbr', [githubIssue()]);
    serve('backend-br', [
      githubIssue({
        number: 9,
        title: '[Remoto] Dev Backend Jr na ACME Ltda.',
        body: `${JOB_BODY}\n\nBoa sorte!`,
        html_url: 'https://github.com/backend-br/vagas/issues/9',
      }),
    ]);

    await collect(FRONT);
    const second = await collect(BACK);

    expect(second).toMatchObject({ createdCount: 1, duplicateCount: 1 });
    const all = await jobs();
    expect(all).toHaveLength(1);
    expect(all[0]!.postings).toHaveLength(2);
    // O conteúdo continua sendo o da primeira publicação.
    expect(all[0]!.company).toBe('Acme');
  });

  it('une duplicatas que chegam ao mesmo tempo', async () => {
    serve('frontendbr', [githubIssue({ number: 1 }), githubIssue({ number: 2 })]);

    await collect(FRONT);

    expect(await jobs()).toHaveLength(1);
  });

  it('separa vagas de mesmo título com descrições diferentes', async () => {
    serve('frontendbr', [
      githubIssue({ number: 1 }),
      githubIssue({ number: 2, body: 'Time de dados: pipelines em Python, Airflow e Spark.' }),
    ]);

    await collect(FRONT);

    expect(await jobs()).toHaveLength(2);
  });

  it('só reprocessa quando o texto muda', async () => {
    serve('frontendbr', [githubIssue()]);
    await collect(FRONT);
    await t.prisma.job.updateMany({ data: { extractionStatus: 'COMPLETED' } });
    const [before] = await jobs();

    // Um comentário muda a data de atualização, não o conteúdo.
    serve('frontendbr', [githubIssue({ updated_at: new Date().toISOString() })]);
    const unchanged = await collect(FRONT);

    expect(unchanged).toMatchObject({ createdCount: 0, updatedCount: 0 });
    expect((await jobs())[0]).toMatchObject({
      extractionStatus: 'COMPLETED',
      updatedAt: before!.updatedAt,
    });

    serve('frontendbr', [githubIssue({ body: `${JOB_BODY}\n- Kubernetes` })]);
    const changed = await collect(FRONT);

    expect(changed).toMatchObject({ createdCount: 0, updatedCount: 1 });
    const [after] = await jobs();
    expect(after).toMatchObject({ id: before!.id, extractionStatus: 'PENDING' });
    expect(after!.description).toContain('Kubernetes');
  });

  it('fecha e reabre a vaga conforme a issue', async () => {
    serve('frontendbr', [githubIssue()]);
    await collect(FRONT);

    serve('frontendbr', [githubIssue({ state: 'closed' })]);
    await collect(FRONT);

    expect((await jobs())[0]!.closedAt).not.toBeNull();
    const list = await t.http().get('/jobs').set(admin).expect(200);
    expect(list.body.total).toBe(0);

    serve('frontendbr', [githubIssue()]);
    await collect(FRONT);
    expect((await jobs())[0]!.closedAt).toBeNull();
  });

  it('só fecha a vaga quando todas as fontes fecharam', async () => {
    serve('frontendbr', [githubIssue()]);
    serve('backend-br', [
      githubIssue({ number: 9, html_url: 'https://github.com/backend-br/vagas/issues/9' }),
    ]);
    await collect(FRONT);
    await collect(BACK);

    serve('frontendbr', [githubIssue({ state: 'closed' })]);
    await collect(FRONT);

    expect((await jobs())[0]!.closedAt).toBeNull();
  });

  it('reprocessa o que ficou pelo caminho', async () => {
    serve('frontendbr', [githubIssue()]);
    await collect(FRONT);
    // Simula uma falha depois de salvar a publicação.
    await t.prisma.jobPosting.updateMany({ data: { processedHash: null, jobId: null } });
    await t.prisma.job.deleteMany();

    await collect(FRONT);

    expect(await jobs()).toHaveLength(1);
  });

  it('coleta a Remotive, fecha o que sumiu e respeita quatro consultas por dia', async () => {
    t.sources.on('remotive.com', () => jsonResponse({ jobs: [remotiveJob()] }));
    await collect('remotive');
    expect((await jobs())[0]).toMatchObject({ company: 'Globex', location: 'Brazil' });

    t.sources.on('remotive.com', () => jsonResponse({ jobs: [] }));
    await t.prisma.jobPosting.updateMany({
      data: { lastSeenAt: new Date(Date.now() - 15 * 86_400_000) },
    });
    for (let i = 0; i < 3; i += 1) await collect('remotive');
    expect((await jobs())[0]!.closedAt).not.toBeNull();

    // A quinta tentativa do dia não chega a consultar a API.
    const { id } = await source('remotive');
    const requests = () =>
      t.sources.requests.filter((url) => url.hostname === 'remotive.com').length;
    expect(requests()).toBe(4);
    await t.http().post(`/sources/${id}/runs`).set(admin).expect(202);
    const queue = t.app.get<Queue>(getQueueToken(QUEUES.sourceCollection));
    await waitFor(
      () => queue.getJobCounts('waiting', 'active'),
      (counts) => counts.waiting === 0 && counts.active === 0,
    );
    expect(requests()).toBe(4);
  });

  it('adia a coleta quando o GitHub pede para esperar', async () => {
    const reset = Math.floor(Date.now() / 1000) + 3600;
    t.sources.on('/repos/frontendbr/', () =>
      jsonResponse(
        {},
        {
          status: 403,
          headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset) },
        },
      ),
    );

    const run = await collect(FRONT);

    expect(run).toMatchObject({ status: 'FAILED', errorMessage: 'RATE_LIMITED' });
    const queue = t.app.get<Queue>(getQueueToken(QUEUES.sourceCollection));
    const [delayed] = await waitFor(
      () => queue.getDelayed(),
      (list) => list.length === 1,
    );
    expect(delayed!.timestamp + delayed!.delay).toBeGreaterThanOrEqual(reset * 1000 - 5_000);
    expect(delayed!.attemptsMade).toBe(0);
    await queue.drain(true);
  });

  it('não avança o cursor quando a coleta falha', async () => {
    t.sources.on('/repos/frontendbr/', () => jsonResponse({}, { status: 404 }));

    const run = await collect(FRONT);

    expect(run).toMatchObject({ status: 'FAILED', errorMessage: 'SOURCE_NOT_FOUND' });
    expect((await source(FRONT)).cursor).toBeNull();
  });

  describe('administração das fontes', () => {
    it('lista as fontes e permite desligar uma', async () => {
      const list = await t.http().get('/sources').set(admin).expect(200);
      const sources = list.body as Source[];
      expect(sources.map(({ key, intervalHours }) => [key, intervalHours])).toEqual([
        [BACK, 4],
        [FRONT, 4],
        ['manual', null],
        ['remotive', 6],
      ]);

      const remotive = sources.find((s) => s.key === 'remotive')!;
      await t
        .http()
        .patch(`/sources/${remotive.id}`)
        .set(admin)
        .send({ enabled: false })
        .expect(200);
      const response = await t.http().post(`/sources/${remotive.id}/runs`).set(admin).expect(409);
      expect(response.body.code).toBe('SOURCE_NOT_COLLECTABLE');
    });

    it('mostra o histórico de coletas', async () => {
      await collect(FRONT);
      const { id } = await source(FRONT);

      const response = await t.http().get(`/sources/${id}/runs`).set(admin).expect(200);

      expect(response.body.total).toBe(1);
      expect(response.body.items[0].status).toBe('SUCCEEDED');
    });

    it('é restrita a administradores', async () => {
      const { auth } = await registerUser(t, 'comum@example.com');
      const { id } = await source(FRONT);

      await t.http().get('/sources').set(auth).expect(403);
      await t.http().patch(`/sources/${id}`).set(auth).send({ enabled: false }).expect(403);
      await t.http().post(`/sources/${id}/runs`).set(auth).expect(403);
      await t.http().get(`/sources/${id}/runs`).set(auth).expect(403);
      await t.http().get('/sources').expect(401);
    });
  });

  describe('agendamento', () => {
    it('não agenda nada quando desligado por configuração', async () => {
      const queue = t.app.get<Queue>(getQueueToken(QUEUES.sourceCollection));

      await expect(queue.getJobSchedulers()).resolves.toEqual([]);
    });
  });
});
