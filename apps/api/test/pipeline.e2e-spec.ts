import type { Feed, JobDetail } from '@radar/shared';

import type { JsonRequest } from '../src/ai/ai-provider';
import { CollectionService } from '../src/ingestion/collection.service';
import { PipelineSweepService } from '../src/pipeline/pipeline-sweep.service';
import { jobExtractionFixture } from './fixtures/job-extraction';
import { githubIssue } from './fixtures/sources';
import { createTestApp, registerUser, type TestApp, waitFor, waitForQueues } from './helpers/app';
import { jsonResponse } from './helpers/fake-source-http';

const preferences = {
  stack: ['Node.js', 'TypeScript'],
  levels: ['JUNIOR'],
  workModels: ['REMOTE'],
  contractTypes: ['CLT'],
  acceptsEnglish: false,
  minSalary: 3500,
};

/** Cada marcador no texto da vaga muda o que a "IA" entende dela. */
function answer({ prompt }: JsonRequest) {
  return jobExtractionFixture({
    ...(prompt.includes('[ingles]') ? { requiresEnglish: true } : {}),
    ...(prompt.includes('[experiente]') ? { minYearsExperience: 4, realLevel: 'MID' } : {}),
    ...(prompt.includes('[fraca]') ? { stack: ['Delphi'], salary: null } : {}),
  });
}

const issue = (number: number, marker = '', overrides: Record<string, unknown> = {}) =>
  githubIssue({
    number,
    title: `[Remoto] Desenvolvedor Júnior ${number} na Acme`,
    body: `Vaga número ${number} ${marker} com descrição própria sobre o produto ${number}.`,
    ...overrides,
  });

describe('análise, score e feed', () => {
  let t: TestApp;
  let auth: { Authorization: string };
  let userId: string;

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await waitForQueues(t);
    await t.reset();
    t.ai.respond = answer;
    ({ auth, userId } = await registerUser(t));
    await savePreferences(preferences);
  });
  afterAll(() => t.close());

  const savePreferences = async (body: object) => {
    await t.http().put('/profile/preferences').set(auth).send(body).expect(200);
    await waitForQueues(t);
  };

  const collect = async (...issues: unknown[]) => {
    t.sources.on('/repos/frontendbr/', () => jsonResponse(issues));
    const source = await t.prisma.source.findUniqueOrThrow({
      where: { key: 'github:frontendbr/vagas' },
    });
    await t.app.get(CollectionService).collect(source.id);
    await waitForQueues(t);
  };

  const sweep = async () => {
    await t.app.get(PipelineSweepService).sweep();
    await waitForQueues(t);
  };

  const feed = async (headers = auth) =>
    (await t.http().get('/feed').set(headers).expect(200)).body as Feed;

  const detail = async (id: string, headers = auth) =>
    (await t.http().get(`/jobs/${id}`).set(headers).expect(200)).body as JobDetail;

  const onlyJob = () => t.prisma.job.findFirstOrThrow({ include: { analysis: true } });

  describe('pipeline', () => {
    it('leva uma vaga coletada até o feed', async () => {
      await collect(issue(1));

      const job = await onlyJob();
      expect(job.extractionStatus).toBe('COMPLETED');
      expect(job.analysis).toMatchObject({ provider: 'fake', titleLevel: 'JUNIOR' });
      const [row] = await t.prisma.$queryRaw<{ dimensions: number }[]>`
        SELECT vector_dims(embedding) AS dimensions FROM jobs`;
      expect(row?.dimensions).toBe(1536);

      const { items, total, pendingAnalysis } = await feed();
      expect({ total, pendingAnalysis }).toEqual({ total: 1, pendingAnalysis: 0 });
      expect(items[0]?.analysis?.summary).toBe('Construir APIs.\nPede Node.js.\nRemoto no Brasil.');
      expect(items[0]?.match).toMatchObject({
        matchedSkills: ['Node.js', 'TypeScript'],
        missingSkills: ['PostgreSQL', 'Docker'],
        stackScore: 50,
        levelScore: 100,
        salaryScore: 100,
        isEligible: true,
      });
    });

    it('registra os tokens de cada chamada', async () => {
      await collect(issue(1));

      const usage = await t.prisma.aiUsage.findMany({ where: { operation: 'JOB_EXTRACTION' } });
      expect(usage).toEqual([expect.objectContaining({ inputTokens: 100, succeeded: true })]);
    });

    it('só chama a IA de novo quando o texto muda', async () => {
      await collect(issue(1));
      await collect(issue(1, '', { updated_at: new Date().toISOString() }));
      await sweep();

      expect(t.ai.jsonRequests).toHaveLength(1);

      await collect(issue(1, '[experiente]'));

      expect(t.ai.jsonRequests).toHaveLength(2);
      expect((await onlyJob()).analysis?.minYearsExperience).toBe(4);
      expect((await feed()).items[0]?.alerts).toContain('JUNIOR_ONLY_IN_TITLE');
    });

    it('não reprocessa uma vaga reenfileirada com o mesmo texto', async () => {
      await collect(issue(1));
      await t.prisma.job.updateMany({ data: { extractionStatus: 'PENDING' } });

      await sweep();

      expect(t.ai.jsonRequests).toHaveLength(1);
      expect((await onlyJob()).extractionStatus).toBe('COMPLETED');
    });

    it('marca "falha na análise" após duas respostas inválidas e não insiste', async () => {
      t.ai.respond = () => ({ realLevel: 'GURU' });

      await collect(issue(1));
      await sweep();

      expect(t.ai.jsonRequests).toHaveLength(2);
      const job = await onlyJob();
      expect(job).toMatchObject({ extractionStatus: 'FAILED', analysis: null });
      expect((await detail(job.id)).analysisStatus).toBe('FAILED');
      expect((await feed()).total).toBe(0);

      // Texto novo merece nova tentativa.
      t.ai.respond = answer;
      await collect(issue(1, 'atualizada'));
      expect((await onlyJob()).extractionStatus).toBe('COMPLETED');
    });

    it('descarta a análise antiga se o texto novo falhar', async () => {
      await collect(issue(1));
      t.ai.respond = () => 'não é JSON';

      await collect(issue(1, 'nova'));

      await expect(t.prisma.jobAnalysis.count()).resolves.toBe(0);
      await expect(t.prisma.match.count()).resolves.toBe(0);
    });

    it('espera sem provedor de IA e retoma pela varredura', async () => {
      t.ai.isConfigured = false;
      await collect(issue(1));

      expect((await onlyJob()).extractionStatus).toBe('PENDING');
      expect(await feed()).toMatchObject({ total: 0, pendingAnalysis: 1 });

      t.ai.isConfigured = true;
      await sweep();

      expect(await feed()).toMatchObject({ total: 1, pendingAnalysis: 0 });
    });

    it('mantém a vaga pendente quando o limite diário acaba', async () => {
      const exhausted = await t.prisma.aiUsage.create({
        data: {
          operation: 'EMBEDDING',
          provider: 'fake',
          model: 'fake',
          inputTokens: 100_000,
          outputTokens: 0,
          succeeded: true,
        },
      });

      await collect(issue(1));
      await sweep();

      expect(t.ai.jsonRequests).toHaveLength(0);
      expect((await onlyJob()).extractionStatus).toBe('PENDING');

      await t.prisma.aiUsage.delete({ where: { id: exhausted.id } });
      await sweep();
      expect((await onlyJob()).extractionStatus).toBe('COMPLETED');
    });

    it('refaz embeddings quando o modelo muda', async () => {
      await collect(issue(1));
      await t.prisma.$executeRaw`UPDATE jobs SET embedding_model = 'antigo'`;

      await sweep();

      expect((await onlyJob()).embeddingModel).toBe('fake:fake-embedding');
    });

    it('recalcula quando os pesos ou o algoritmo mudam', async () => {
      await collect(issue(1));
      const [before] = await t.prisma.match.findMany();
      await t.prisma.match.updateMany({ data: { scoringVersion: 'antiga', score: 1 } });

      await sweep();

      const [after] = await t.prisma.match.findMany();
      expect(after).toMatchObject({ scoringVersion: before!.scoringVersion, score: before!.score });
    });
  });

  describe('feed', () => {
    const titles = (result: Feed) => result.items.map((item) => item.title);

    it('ordena pelo score', async () => {
      await collect(issue(1, '[fraca]'), issue(2));

      const result = await feed();

      expect(titles(result)).toEqual(['Desenvolvedor Júnior 2', 'Desenvolvedor Júnior 1']);
      expect(result.items[1]?.alerts).toContain('SALARY_NOT_INFORMED');
    });

    it('esconde o que as preferências eliminam e explica no detalhe', async () => {
      await collect(issue(1, '[ingles]'), issue(2));

      expect(titles(await feed())).toEqual(['Desenvolvedor Júnior 2']);
      const english = await t.prisma.job.findFirstOrThrow({
        where: { title: 'Desenvolvedor Júnior 1' },
      });
      expect((await detail(english.id)).match).toMatchObject({
        isEligible: false,
        exclusionReasons: ['ENGLISH_REQUIRED'],
      });
    });

    it('aplica as preferências novas', async () => {
      await collect(issue(1, '[ingles]'));
      expect((await feed()).total).toBe(0);

      await savePreferences({ ...preferences, acceptsEnglish: true });

      expect((await feed()).total).toBe(1);
    });

    it('calcula as vagas antigas quando o perfil é criado depois', async () => {
      await collect(issue(1));
      const late = await registerUser(t, 'nova@example.com');
      expect((await feed(late.auth)).total).toBe(0);

      await t.http().put('/profile/preferences').set(late.auth).send(preferences).expect(200);

      await waitFor(
        () => feed(late.auth),
        (result) => result.total === 1,
      );
    });

    it('não traz de volta uma vaga descartada', async () => {
      await collect(issue(1));
      await t.prisma.match.updateMany({ data: { dismissedAt: new Date() } });

      await savePreferences({ ...preferences, stack: ['Vue'] });

      expect((await feed()).total).toBe(0);
    });

    it('tira vagas fechadas e as recalcula ao reabrir', async () => {
      await collect(issue(1, '[ingles]'));
      await collect(issue(1, '[ingles]', { state: 'closed' }));
      await savePreferences({ ...preferences, acceptsEnglish: true });
      expect((await feed()).total).toBe(0);

      await collect(issue(1, '[ingles]'));

      expect((await feed()).total).toBe(1);
    });

    it('mostra vagas manuais só a quem as cadastrou', async () => {
      const other = await registerUser(t, 'outra@example.com');
      await t.http().put('/profile/preferences').set(other.auth).send(preferences).expect(200);

      await t
        .http()
        .post('/jobs/manual')
        .set(auth)
        .send({
          url: 'https://careers.example.com/1',
          title: 'Dev Júnior',
          description: 'Descrição colada pela pessoa, com detalhes suficientes sobre a vaga.',
        })
        .expect(202);
      await waitForQueues(t);
      await sweep();

      expect((await feed()).total).toBe(1);
      expect((await feed(other.auth)).total).toBe(0);
      await expect(t.prisma.match.findMany({ select: { userId: true } })).resolves.toEqual([
        { userId },
      ]);
    });

    it('pagina o resultado', async () => {
      await collect(issue(1), issue(2), issue(3));

      const response = await t.http().get('/feed?page=2&pageSize=2').set(auth).expect(200);

      expect(response.body).toMatchObject({ page: 2, pageSize: 2, total: 3 });
      expect(response.body.items).toHaveLength(1);
    });
  });
});
