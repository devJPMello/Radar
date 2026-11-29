import type { ApplicationDetail, ApplicationStage, Board, Feed, Insights } from '@radar/shared';

import { demoResume } from '../prisma/seed-data/demo-resume';
import { seedDemoJobs } from '../prisma/seed-data/seed-demo-jobs';
import { createTestApp, registerUser, type TestApp, waitForQueues } from './helpers/app';

const preferences = {
  stack: ['React'],
  levels: ['JUNIOR'],
  workModels: [],
  contractTypes: [],
  acceptsEnglish: true,
  minSalary: null,
};

describe('kanban de candidaturas', () => {
  let t: TestApp;
  let auth: { Authorization: string };
  let userId: string;
  let jobIds: string[];

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await waitForQueues(t);
    await t.reset();
    t.ai.isConfigured = false;
    await seedDemoJobs(t.prisma);
    ({ auth, userId } = await registerUser(t));
    await t.http().put('/profile/preferences').set(auth).send(preferences).expect(200);
    await waitForQueues(t);
    jobIds = (await t.prisma.job.findMany({ orderBy: { title: 'asc' } })).map((job) => job.id);
  });
  afterAll(() => t.close());

  const save = async (job: number) =>
    (await t.http().put(`/jobs/${jobIds[job]!}/saved`).set(auth).expect(200)).body.id as string;

  const move = (id: string, stage: ApplicationStage, position = 0) =>
    t.http().put(`/applications/${id}/position`).set(auth).send({ stage, position });

  const patch = (id: string, body: object) =>
    t.http().patch(`/applications/${id}`).set(auth).send(body);

  const board = async () =>
    (await t.http().get('/applications').set(auth).expect(200)).body as Board;

  const detail = async (id: string) =>
    (await t.http().get(`/applications/${id}`).set(auth).expect(200)).body as ApplicationDetail;

  /** Os cartões de uma coluna, na ordem. */
  const column = async (stage: ApplicationStage) => {
    const cards = (await board()).items.filter((card) => card.stage === stage);
    expect(cards.map((card) => card.position)).toEqual(cards.map((_, index) => index));
    return cards.map((card) => card.id);
  };

  const confirmResume = async () =>
    t.prisma.resumeVersion.create({
      data: {
        userId,
        version: 1,
        kind: 'BASE',
        status: 'CONFIRMED',
        confirmedAt: new Date(),
        content: demoResume,
        contentHash: 'base',
      },
    });

  const age = (id: string, days: number) =>
    t.prisma.application.update({
      where: { id },
      data: { stageChangedAt: new Date(Date.now() - days * 86_400_000) },
    });

  describe('ordem e movimento', () => {
    it('persiste a ordem dentro da coluna sem gerar histórico', async () => {
      const [a, b, c] = [await save(0), await save(1), await save(2)];

      await move(c, 'SAVED', 0).expect(200);

      await expect(column('SAVED')).resolves.toEqual([c, a, b]);
      await expect(t.prisma.applicationEvent.count()).resolves.toBe(3);
    });

    it('move entre colunas, na posição pedida, e registra o evento', async () => {
      const [a, b, c] = [await save(0), await save(1), await save(2)];
      await move(a, 'APPLIED').expect(200);

      const moved = await move(c, 'APPLIED', 1).expect(200);

      expect(moved.body).toMatchObject({ stage: 'APPLIED', position: 1 });
      await expect(column('APPLIED')).resolves.toEqual([a, c]);
      await expect(column('SAVED')).resolves.toEqual([b]);
      expect((await detail(c)).events.map((e) => [e.fromStage, e.toStage])).toEqual([
        [null, 'SAVED'],
        ['SAVED', 'APPLIED'],
      ]);
    });

    it('registra todos os movimentos de etapa', async () => {
      const id = await save(0);
      for (const stage of ['APPLIED', 'INTERVIEW', 'TECHNICAL_TEST', 'OFFER', 'CLOSED'] as const) {
        await move(id, stage).expect(200);
      }

      expect((await detail(id)).events.map((event) => event.toStage)).toEqual([
        'SAVED',
        'APPLIED',
        'INTERVIEW',
        'TECHNICAL_TEST',
        'OFFER',
        'CLOSED',
      ]);
    });

    it('mantém posições consistentes com movimentos simultâneos', async () => {
      const ids = [await save(0), await save(1), await save(2), await save(3)];

      await Promise.all(ids.map((id) => move(id, 'APPLIED', 0).expect(200)));

      expect(await column('APPLIED')).toHaveLength(4);
    });

    it('ajusta datas e guarda a versão do currículo enviada', async () => {
      const resume = await confirmResume();
      const id = await save(0);
      expect((await detail(id)).resumeVersion).toBeNull();

      const applied = await move(id, 'APPLIED').expect(200);

      expect(applied.body.appliedAt).not.toBeNull();
      expect(applied.body.resumeVersion).toEqual({ id: resume.id, version: 1, kind: 'BASE' });

      const back = await move(id, 'SAVED').expect(200);
      expect(back.body.appliedAt).toBeNull();
    });

    it('anexa o currículo ao marcar como candidatado pelo feed', async () => {
      const resume = await confirmResume();

      await t.http().put(`/jobs/${jobIds[0]!}/applied`).set(auth).expect(200);

      expect((await board()).items[0]?.resumeVersion?.id).toBe(resume.id);
    });

    it('fecha o buraco ao remover um cartão', async () => {
      const [a, b, c] = [await save(0), await save(1), await save(2)];

      await t.http().delete(`/applications/${b}`).set(auth).expect(204);

      await expect(column('SAVED')).resolves.toEqual([a, c]);
      await expect(t.prisma.applicationEvent.count()).resolves.toBe(2);
    });

    it('recusa etapas e posições inválidas', async () => {
      const id = await save(0);

      await move(id, 'GHOSTED' as ApplicationStage).expect(400);
      await move(id, 'APPLIED', -1).expect(400);
    });
  });

  describe('dados da candidatura', () => {
    it('guarda anotações, contato, datas e motivo', async () => {
      const id = await save(0);
      await move(id, 'CLOSED').expect(200);

      await patch(id, {
        notes: '  Falei com o time.  ',
        recruiterName: 'Joana',
        recruiterContact: 'joana@example.com',
        nextStepAt: '2026-12-05T14:00:00.000Z',
        closedReason: 'REJECTED',
      }).expect(200);

      await expect(detail(id)).resolves.toMatchObject({
        notes: 'Falei com o time.',
        recruiterName: 'Joana',
        recruiterContact: 'joana@example.com',
        nextStepAt: '2026-12-05T14:00:00.000Z',
        closedReason: 'REJECTED',
      });
    });

    it('muda só o que foi enviado e apaga com texto vazio', async () => {
      const id = await save(0);
      await patch(id, { notes: 'nota', recruiterName: 'Joana' }).expect(200);

      await patch(id, { notes: '' }).expect(200);

      await expect(detail(id)).resolves.toMatchObject({ notes: null, recruiterName: 'Joana' });
    });

    it('limpa o motivo ao reabrir', async () => {
      const id = await save(0);
      await move(id, 'CLOSED').expect(200);
      await patch(id, { closedReason: 'WITHDRAWN' }).expect(200);

      const reopened = await move(id, 'INTERVIEW').expect(200);

      expect(reopened.body.closedReason).toBeNull();
    });

    it.each<[string, object]>([
      ['motivo em candidatura aberta', { closedReason: 'REJECTED' }],
      ['um campo desconhecido', { stage: 'OFFER' }],
      ['uma data inválida', { appliedAt: 'ontem' }],
    ])('recusa %s', async (_name, body) => {
      await patch(await save(0), body).expect(400);
    });

    it('só aceita currículo confirmado e do próprio usuário', async () => {
      const id = await save(0);
      const draft = await t.prisma.resumeVersion.create({
        data: { userId, version: 2, kind: 'BASE', content: demoResume, contentHash: 'd' },
      });
      const other = await registerUser(t, 'outra@example.com');
      const foreign = await t.prisma.resumeVersion.create({
        data: {
          userId: other.userId,
          version: 1,
          kind: 'BASE',
          status: 'CONFIRMED',
          confirmedAt: new Date(),
          content: demoResume,
          contentHash: 'f',
        },
      });

      for (const resumeVersionId of [draft.id, foreign.id]) {
        const response = await patch(id, { resumeVersionId }).expect(400);
        expect(response.body.code).toBe('INVALID_APPLICATION_UPDATE');
      }
      const resume = await confirmResume();
      await patch(id, { resumeVersionId: resume.id }).expect(200);
    });

    it('esconde candidaturas de outras pessoas', async () => {
      const id = await save(0);
      const { auth: as } = await registerUser(t, 'intrusa@example.com');

      await t.http().get(`/applications/${id}`).set(as).expect(404);
      await t.http().patch(`/applications/${id}`).set(as).send({ notes: 'x' }).expect(404);
      await t
        .http()
        .put(`/applications/${id}/position`)
        .set(as)
        .send({ stage: 'OFFER', position: 0 })
        .expect(404);
      await t.http().post(`/applications/${id}/follow-up`).set(as).expect(404);
      await t.http().delete(`/applications/${id}`).set(as).expect(404);
      const list = await t.http().get('/applications').set(as).expect(200);
      expect(list.body.items).toEqual([]);
    });
  });

  describe('follow-up', () => {
    it('sugere depois de 15 dias em "aplicada" e some quando é feito', async () => {
      const id = await save(0);
      await move(id, 'APPLIED').expect(200);
      expect((await detail(id)).followUp).toBeNull();

      await age(id, 16);
      expect((await detail(id)).followUp).toEqual({ daysWaiting: 16 });

      const done = await t.http().post(`/applications/${id}/follow-up`).set(auth).expect(200);
      expect(done.body.followUp).toBeNull();
    });

    it('não conta o tempo de um reordenamento', async () => {
      const [a, b] = [await save(0), await save(1)];
      await move(a, 'APPLIED').expect(200);
      await move(b, 'APPLIED', 1).expect(200);
      await age(a, 20);

      await move(a, 'APPLIED', 1).expect(200);

      expect((await detail(a)).followUp).toEqual({ daysWaiting: 20 });
    });

    it('só vale para quem aguarda resposta', async () => {
      await t
        .http()
        .post(`/applications/${await save(0)}/follow-up`)
        .set(auth)
        .expect(409);
    });
  });

  describe('insights', () => {
    it('resume as candidaturas e as vagas', async () => {
      const [a, b] = [await save(0), await save(1)];
      await save(2);
      await move(a, 'APPLIED').expect(200);
      await move(b, 'APPLIED').expect(200);
      await move(b, 'INTERVIEW').expect(200);
      await age(a, 20);

      const body = (await t.http().get('/insights').set(auth).expect(200)).body as Insights;

      expect(body.applications).toMatchObject({
        total: 3,
        advanceRate: 0.5,
        awaitingFollowUp: 1,
      });
      expect(body.applications.funnel.map((step) => step.count)).toEqual([3, 2, 1, 0]);
      expect(body.applications.weekly.at(-1)?.count).toBe(2);

      const feed = (await t.http().get('/feed?pageSize=50').set(auth).expect(200)).body as Feed;
      expect(body.market).toMatchObject({
        analyzedJobs: 11,
        juniorOnlyInTitle: 1,
        feedJobs: feed.total,
      });
      expect(body.market.topMissingSkills.length).toBeGreaterThan(0);
    });

    it('não mistura dados de pessoas diferentes', async () => {
      await save(0);
      const { auth: as } = await registerUser(t, 'nova@example.com');

      const response = await t.http().get('/insights').set(as).expect(200);

      expect(response.body.applications.total).toBe(0);
      expect(response.body.market.feedJobs).toBe(0);
    });
  });
});
