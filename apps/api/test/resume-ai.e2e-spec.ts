import {
  type CoverLetter,
  type CoverLetterState,
  type ResumeAnalysisState,
  type Tailoring,
  type TailoringList,
  resumeContentSchema,
} from '@radar/shared';

import type { JsonRequest } from '../src/ai/ai-provider';
import { demoResume } from '../prisma/seed-data/demo-resume';
import { seedDemoJobs } from '../prisma/seed-data/seed-demo-jobs';
import { seedDemoTailoring } from '../prisma/seed-data/seed-demo-tailoring';
import { contentHash } from '../src/common/hash';
import { createTestApp, registerUser, type TestApp, waitForQueues } from './helpers/app';

/** A vaga de back-end pede o que o currículo de demonstração não tem. */
const MISSING = ['AWS', 'Redis', 'Kubernetes', 'Kafka'];

const analysis = (score: number) => ({
  score,
  met: [{ requirement: 'APIs em Node.js', evidence: 'API para empréstimo de livros' }],
  weaklyShown: [
    {
      requirement: 'Docker',
      evidence: 'Subiu o ambiente local com Docker Compose.',
      advice: 'Cite Docker nas habilidades.',
    },
  ],
  missing: ['Redis', 'AWS'],
  missingKeywords: ['Redis', 'AWS', 'Node.js'],
  suggestions: [{ section: 'SKILLS', text: 'Inclua Docker.' }],
});

/** Uma IA que obedece em parte e inventa em parte. */
const tailoring = {
  summary: {
    text: 'APIs em Node.js com PostgreSQL, publicadas na AWS com Kubernetes.',
    rationale: 'A vaga pede nuvem.',
  },
  skills: {
    items: ['Node.js', 'PostgreSQL', 'Docker', 'TypeScript', 'JavaScript', 'React', 'Git', 'Jest'],
    rationale: 'A vaga pede back-end.',
  },
  experiences: [
    {
      id: 'exp-1',
      highlights: ['Criou filas com Kafka e cache com Redis.'],
      rationale: 'A vaga pede cache.',
    },
  ],
  projects: [
    {
      id: 'proj-1',
      description: null,
      highlights: ['Subiu o ambiente com Docker Compose e modelou o banco em PostgreSQL.'],
      rationale: 'Destaca infraestrutura.',
    },
  ],
  projectOrder: null,
};

describe('currículo diante da vaga', () => {
  let t: TestApp;
  let auth: { Authorization: string };
  let userId: string;
  let jobId: string;
  let scores: number[];

  const respond = (request: JsonRequest) => {
    if (request.schemaName === 'resume_analysis') return analysis(scores.shift() ?? 80);
    if (request.schemaName === 'resume_tailoring') return tailoring;
    return {
      paragraphs: [
        'Prezada equipe do Banco Imaginário,',
        'Criei uma API em Node.js com PostgreSQL. Tenho experiência com Kubernetes.',
        'Atenciosamente,\nAlex Demonstração',
      ],
    };
  };

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await waitForQueues(t);
    await t.reset();
    t.ai.isConfigured = false;
    await seedDemoJobs(t.prisma);
    ({ auth, userId } = await registerUser(t));
    ({ jobId } = (await t.prisma.jobPosting.findFirstOrThrow({
      where: { externalId: 'backend-junior' },
    })) as { jobId: string });
    await waitForQueues(t);
    t.ai.isConfigured = true;
    t.ai.respond = respond;
    scores = [55, 82];
  });
  afterAll(() => t.close());

  const confirmResume = (owner = userId) =>
    t.prisma.resumeVersion.create({
      data: {
        userId: owner,
        version: 1,
        kind: 'BASE',
        status: 'CONFIRMED',
        confirmedAt: new Date(),
        content: demoResume,
        contentHash: 'base',
      },
    });

  const calls = (schemaName: string) =>
    t.ai.jsonRequests.filter((request) => request.schemaName === schemaName);

  const analysisState = async () =>
    (await t.http().get(`/jobs/${jobId}/resume-analysis`).set(auth).expect(200))
      .body as ResumeAnalysisState;

  const analyze = async () => {
    await t.http().post(`/jobs/${jobId}/resume-analysis`).set(auth).send({}).expect(202);
    await waitForQueues(t);
    return (await analysisState()).analysis!;
  };

  const getTailoring = async (id: string) =>
    (await t.http().get(`/tailorings/${id}`).set(auth).expect(200)).body as Tailoring;

  const tailor = async () => {
    const response = await t.http().post(`/jobs/${jobId}/tailorings`).set(auth).expect(202);
    await waitForQueues(t);
    return getTailoring((response.body as Tailoring).id);
  };

  const find = (value: Tailoring, targetPath: string) =>
    value.suggestions.find((suggestion) => suggestion.targetPath === targetPath)!;

  const decide = (id: string, suggestionId: string, body: object) =>
    t.http().patch(`/tailorings/${id}/suggestions/${suggestionId}`).set(auth).send(body);

  const acceptAllowed = async (value: Tailoring) => {
    for (const suggestion of value.suggestions.filter((s) => !s.isBlocked)) {
      await decide(value.id, suggestion.id, { decision: 'ACCEPTED' }).expect(200);
    }
  };

  const save = (id: string) => t.http().post(`/tailorings/${id}/save`).set(auth);

  describe('análise', () => {
    it('pede um currículo base antes', async () => {
      const response = await t
        .http()
        .post(`/jobs/${jobId}/resume-analysis`)
        .set(auth)
        .send({})
        .expect(409);

      expect(response.body.code).toBe('RESUME_REQUIRED');
      await expect(analysisState()).resolves.toMatchObject({
        resumeVersion: null,
        analysis: null,
      });
    });

    it('roda na fila, confere as provas e fica em cache', async () => {
      await confirmResume();
      await expect(analysisState()).resolves.toMatchObject({ analysis: null });

      const result = await analyze();

      expect(result).toMatchObject({
        status: 'COMPLETED',
        score: 55,
        result: { met: [{ verified: true }], missingKeywords: ['Redis', 'AWS'] },
      });
      await analyze();
      expect(calls('resume_analysis')).toHaveLength(1);
    });

    it('não envia nome, e-mail nem links para a IA', async () => {
      await confirmResume();
      await analyze();

      const [request] = calls('resume_analysis');
      expect(request!.prompt).not.toContain('alex.demo@example.com');
      expect(request!.prompt).not.toContain('Alex Demonstração');
      expect(request!.prompt).not.toContain('github.com/exemplo"');
    });

    it('refaz quando o texto da vaga muda', async () => {
      await confirmResume();
      await analyze();
      await t.prisma.job.update({ where: { id: jobId }, data: { contentHash: 'texto-novo' } });

      await expect(analysisState()).resolves.toMatchObject({ analysis: null });
      await analyze();
      expect(calls('resume_analysis')).toHaveLength(2);
    });

    it('tenta de novo uma vez e marca a falha', async () => {
      await confirmResume();
      t.ai.respond = () => 'isto não é JSON';

      const result = await analyze();

      expect(result).toMatchObject({ status: 'FAILED', failureReason: 'AI_INVALID_RESPONSE' });
      expect(calls('resume_analysis')).toHaveLength(2);

      // Só um novo pedido da pessoa gasta tokens outra vez.
      t.ai.respond = respond;
      await expect(analyze()).resolves.toMatchObject({ status: 'COMPLETED' });
    });

    it('sem provedor de IA, avisa em vez de enfileirar', async () => {
      await confirmResume();
      t.ai.isConfigured = false;

      const response = await t
        .http()
        .post(`/jobs/${jobId}/resume-analysis`)
        .set(auth)
        .send({})
        .expect(503);

      expect(response.body.code).toBe('AI_NOT_CONFIGURED');
      await expect(analysisState()).resolves.toMatchObject({ aiAvailable: false });
    });
  });

  describe('ajuste', () => {
    beforeEach(async () => {
      await confirmResume();
      await analyze();
    });

    it('propõe sugestões e bloqueia o que não está no currículo', async () => {
      const value = await tailor();

      expect(value.status).toBe('READY');
      expect(value.gaps).toEqual(['Redis', 'AWS']);
      expect(find(value, 'summary')).toMatchObject({
        isBlocked: true,
        violations: [
          { kind: 'TECHNOLOGY', value: 'AWS' },
          { kind: 'TECHNOLOGY', value: 'Kubernetes' },
        ],
      });
      expect(find(value, 'experiences.exp-1.highlights').isBlocked).toBe(true);
      expect(find(value, 'skills').isBlocked).toBe(false);
      expect(find(value, 'projects.proj-1.highlights').isBlocked).toBe(false);
    });

    it('não repete a chamada enquanto o ajuste estiver aberto', async () => {
      const first = await tailor();
      const again = await tailor();

      expect(again.id).toBe(first.id);
      expect(calls('resume_tailoring')).toHaveLength(1);
    });

    it('recusa aceitar uma sugestão bloqueada, até o texto ser corrigido', async () => {
      const value = await tailor();
      const { id } = find(value, 'summary');

      const refused = await decide(value.id, id, { decision: 'ACCEPTED' }).expect(409);
      expect(refused.body.code).toBe('SUGGESTION_BLOCKED');

      const fixed = await decide(value.id, id, {
        edited: 'APIs em Node.js com PostgreSQL.',
        decision: 'ACCEPTED',
      }).expect(200);
      expect(find(fixed.body as Tailoring, 'summary')).toMatchObject({
        isBlocked: false,
        decision: 'ACCEPTED',
        edited: 'APIs em Node.js com PostgreSQL.',
      });

      // Editar de novo, agora inventando, desfaz o aceite.
      const broken = await decide(value.id, id, { edited: 'Cinco anos com Kafka.' }).expect(200);
      expect(find(broken.body as Tailoring, 'summary')).toMatchObject({
        isBlocked: true,
        decision: 'PENDING',
      });

      const reset = await decide(value.id, id, { edited: null }).expect(200);
      expect(find(reset.body as Tailoring, 'summary').edited).toBeNull();
    });

    it('recusa um texto que não cabe no campo', async () => {
      const value = await tailor();

      await decide(value.id, find(value, 'skills').id, { edited: 'texto solto' }).expect(400);
    });

    it('nunca leva uma lacuna para a versão ajustada, mesmo aceitando tudo', async () => {
      const value = await tailor();
      for (const suggestion of value.suggestions) {
        await decide(value.id, suggestion.id, { decision: 'ACCEPTED' });
      }

      const saved = (await save(value.id).expect(200)).body as Tailoring;

      const version = await t.prisma.resumeVersion.findUniqueOrThrow({
        where: { id: saved.resultVersion!.id },
      });
      const text = JSON.stringify(version.content);
      for (const term of MISSING) expect(text).not.toContain(term);
      expect(text).toContain('Subiu o ambiente com Docker Compose e modelou');
    });

    it('salva a versão, liga ao cartão da vaga e compara as notas', async () => {
      const value = await tailor();
      await acceptAllowed(value);

      await save(value.id).expect(200);
      await waitForQueues(t);
      const saved = await getTailoring(value.id);

      expect(saved).toMatchObject({
        status: 'SAVED',
        scoreBefore: 55,
        scoreAfter: 82,
        afterStatus: 'COMPLETED',
        resultVersion: { kind: 'TAILORED', version: 2 },
      });
      const version = await t.prisma.resumeVersion.findUniqueOrThrow({
        where: { id: saved.resultVersion!.id },
      });
      expect(version).toMatchObject({ jobId, status: 'CONFIRMED', parentId: saved.baseVersion.id });
      await expect(
        t.prisma.application.findUniqueOrThrow({ where: { id: saved.applicationId! } }),
      ).resolves.toMatchObject({ stage: 'SAVED', resumeVersionId: version.id });
      // O currículo base continua sendo a referência.
      const base = await t.http().get('/resumes/base').set(auth).expect(200);
      expect(base.body.version).toBe(1);

      const list = await t.http().get(`/jobs/${jobId}/tailorings`).set(auth).expect(200);
      expect((list.body as TailoringList).items).toHaveLength(1);

      const closed = await save(value.id).expect(409);
      expect(closed.body.code).toBe('TAILORING_NOT_EDITABLE');
    });

    it('não troca o currículo de uma candidatura já enviada', async () => {
      await t.http().put(`/jobs/${jobId}/applied`).set(auth).expect(200);
      const before = await t.prisma.application.findFirstOrThrow({ where: { userId } });

      const value = await tailor();
      await acceptAllowed(value);
      await save(value.id).expect(200);

      await expect(
        t.prisma.application.findUniqueOrThrow({ where: { id: before.id } }),
      ).resolves.toMatchObject({ resumeVersionId: before.resumeVersionId });
    });

    it('exige ao menos uma sugestão aceita', async () => {
      const value = await tailor();

      await save(value.id).expect(409);
      await expect(t.prisma.resumeVersion.count()).resolves.toBe(1);
    });

    it('esconde o ajuste e o currículo de outras pessoas', async () => {
      const value = await tailor();
      const other = await registerUser(t, 'outra@example.com');

      await t.http().get(`/tailorings/${value.id}`).set(other.auth).expect(404);
      await t.http().post(`/tailorings/${value.id}/save`).set(other.auth).expect(404);
      await t
        .http()
        .get(`/jobs/${jobId}/resume-analysis?resumeVersionId=${value.baseVersion.id}`)
        .set(other.auth)
        .expect(404);
    });
  });

  describe('carta de apresentação', () => {
    it('remove as frases que inventam e guarda o resto', async () => {
      await confirmResume();

      const created = await t
        .http()
        .post(`/jobs/${jobId}/cover-letter`)
        .set(auth)
        .send({})
        .expect(201);
      const letter = created.body as CoverLetter;

      expect(letter.content).toContain('Criei uma API em Node.js com PostgreSQL.');
      expect(letter.content).not.toContain('Kubernetes');
      expect(letter.violations).toEqual([{ kind: 'TECHNOLOGY', value: 'Kubernetes' }]);

      const latest = await t.http().get(`/jobs/${jobId}/cover-letter`).set(auth).expect(200);
      expect((latest.body as CoverLetterState).coverLetter?.id).toBe(letter.id);
    });

    it('explica quando a IA falha', async () => {
      await confirmResume();
      t.ai.respond = () => 'isto não é JSON';

      const response = await t
        .http()
        .post(`/jobs/${jobId}/cover-letter`)
        .set(auth)
        .send({})
        .expect(502);

      expect(response.body.code).toBe('AI_FAILED');
    });
  });

  describe('PDF', () => {
    it('exporta a versão ajustada só para quem é dono dela', async () => {
      await confirmResume();
      const value = await tailor();
      await acceptAllowed(value);
      const saved = (await save(value.id).expect(200)).body as Tailoring;
      const path = `/resumes/versions/${saved.resultVersion!.id}/pdf`;

      const response = await t.http().get(path).set(auth).buffer(true).expect(200);

      expect(response.headers['content-type']).toBe('application/pdf');
      expect(response.headers['content-disposition']).toBe(
        'attachment; filename="curriculo-v2.pdf"',
      );
      expect((response.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
      const other = await registerUser(t, 'outra@example.com');
      await t.http().get(path).set(other.auth).expect(404);
      await t.http().get(path).expect(401);
    });

    it('não exporta rascunho', async () => {
      const draft = await t.prisma.resumeVersion.create({
        data: { userId, version: 1, kind: 'BASE', content: demoResume, contentHash: 'base' },
      });

      await t.http().get(`/resumes/versions/${draft.id}/pdf`).set(auth).expect(404);
    });
  });

  it('a demonstração funciona sem provedor de IA', async () => {
    const content = resumeContentSchema.parse(demoResume);
    const base = await confirmResume();
    await t.prisma.resumeVersion.update({
      where: { id: base.id },
      data: { contentHash: contentHash(content) },
    });
    t.ai.isConfigured = false;

    await seedDemoTailoring(t.prisma, userId);
    await seedDemoTailoring(t.prisma, userId);

    await expect(analysisState()).resolves.toMatchObject({
      aiAvailable: false,
      analysis: { status: 'COMPLETED', score: 58 },
    });
    const open = await tailor();
    expect(open.status).toBe('READY');
    expect(open.suggestions.filter((s) => s.isBlocked).map((s) => s.targetPath)).toEqual([
      'experiences.exp-1.highlights',
    ]);
    await acceptAllowed(open);
    const saved = (await save(open.id).expect(200)).body as Tailoring;
    expect(saved).toMatchObject({ status: 'SAVED', scoreBefore: 58, afterStatus: null });

    const frontend = await t.prisma.jobPosting.findFirstOrThrow({
      where: { externalId: 'frontend-junior' },
    });
    const list = await t.http().get(`/jobs/${frontend.jobId!}/tailorings`).set(auth).expect(200);
    expect((list.body as TailoringList).items).toMatchObject([
      { status: 'SAVED', scoreBefore: 68, scoreAfter: 84 },
    ]);
    const letter = await t
      .http()
      .get(`/jobs/${frontend.jobId!}/cover-letter`)
      .set(auth)
      .expect(200);
    expect((letter.body as CoverLetterState).coverLetter?.violations).toEqual([
      { kind: 'TECHNOLOGY', value: 'Kubernetes' },
    ]);
    expect(t.ai.jsonRequests).toHaveLength(0);
  });

  it('registra os tokens de cada operação', async () => {
    await confirmResume();
    await analyze();
    await tailor();

    const operations = await t.prisma.aiUsage.findMany({ where: { userId } });
    expect(operations.map((row) => row.operation).sort()).toEqual([
      'RESUME_ANALYSIS',
      'RESUME_TAILORING',
    ]);
  });
});
