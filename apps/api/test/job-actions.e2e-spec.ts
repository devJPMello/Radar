import type { Feed, FeedItem, JobApplication, JobDetail } from '@radar/shared';

import { seedDemoJobs } from '../prisma/seed-data/seed-demo-jobs';
import { MatchingService } from '../src/matching/matching.service';
import { createTestApp, registerUser, type TestApp, waitForQueues } from './helpers/app';

const preferences = {
  stack: ['React', 'TypeScript'],
  levels: ['JUNIOR'],
  workModels: [],
  contractTypes: [],
  acceptsEnglish: true,
  minSalary: null,
};

describe('feed: filtros e ações', () => {
  let t: TestApp;
  let auth: { Authorization: string };
  let userId: string;

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await waitForQueues(t);
    await t.reset();
    // Sem IA: as vagas de demonstração já vêm analisadas.
    t.ai.isConfigured = false;
    await seedDemoJobs(t.prisma);
    ({ auth, userId } = await registerUser(t));
    await t.http().put('/profile/preferences').set(auth).send(preferences).expect(200);
    await waitForQueues(t);
  });
  afterAll(() => t.close());

  const feed = async (query = '') =>
    (await t.http().get(`/feed?pageSize=50${query}`).set(auth).expect(200)).body as Feed;

  const titles = async (query: string) => (await feed(query)).items.map((item) => item.title);

  const find = async (title: string): Promise<FeedItem> => {
    const item = (await feed()).items.find((entry) => entry.title === title);
    if (!item) throw new Error(`"${title}" não está no feed`);
    return item;
  };

  const detail = async (id: string) =>
    (await t.http().get(`/jobs/${id}`).set(auth).expect(200)).body as JobDetail;

  describe('consistência', () => {
    it('grava o recálculo por inteiro: o feed nunca mostra uma parte', async () => {
      await t.prisma.match.deleteMany();
      // Faz a gravação falhar no meio do lote.
      await t.prisma.$executeRaw`
        CREATE FUNCTION fail_one_match() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          IF (SELECT title FROM jobs WHERE id = NEW.job_id) = 'Programador Júnior' THEN
            RAISE EXCEPTION 'falha proposital';
          END IF;
          RETURN NEW;
        END $$`;
      await t.prisma.$executeRaw`
        CREATE TRIGGER fail_one_match BEFORE INSERT ON matches
        FOR EACH ROW EXECUTE FUNCTION fail_one_match()`;
      try {
        await expect(t.app.get(MatchingService).matchUser(userId)).rejects.toThrow();
        await expect(t.prisma.match.count()).resolves.toBe(0);
      } finally {
        await t.prisma.$executeRaw`DROP TRIGGER fail_one_match ON matches`;
        await t.prisma.$executeRaw`DROP FUNCTION fail_one_match()`;
      }
    });
  });

  describe('filtros rápidos', () => {
    it.each([
      ['&workModel=ONSITE', ['Desenvolvedor Java Júnior']],
      ['&level=INTERN', ['Estágio em Desenvolvimento Web']],
      ['&contractType=INTERNSHIP', ['Estágio em Desenvolvimento Web']],
      ['&q=banco', ['Pessoa Desenvolvedora Back-end Jr']],
      ['&q=REACT', ['Desenvolvedor React Júnior']],
    ])('%s', async (query, expected) => {
      await expect(titles(query)).resolves.toEqual(expected);
    });

    it.each([
      ['withSalary', 'Programador Júnior'],
      ['noEnglish', 'Junior Software Engineer'],
      ['recent', 'Desenvolvedor React Júnior'],
      ['honestLevel', 'Desenvolvedor Full Stack Júnior'],
    ])('%s esconde "%s" e mantém as demais', async (flag, hidden) => {
      const all = await titles('');
      const filtered = await titles(`&${flag}=true`);

      expect(all).toContain(hidden);
      expect(filtered).not.toContain(hidden);
      expect(filtered).toContain('Desenvolvedor Front-end Júnior');
    });

    it('combina filtros e conta o total filtrado', async () => {
      const result = await feed('&workModel=REMOTE&withSalary=true&level=JUNIOR');

      expect(result.total).toBe(result.items.length);
      for (const item of result.items) {
        expect(item.analysis).toMatchObject({ workModel: 'REMOTE', realLevel: 'JUNIOR' });
        expect(item.analysis?.salary).not.toBeNull();
      }
    });

    it('filtra por fonte', async () => {
      await expect(titles('&source=remotive')).resolves.toEqual([]);
      expect((await titles('&source=demo')).length).toBeGreaterThan(0);

      const sources = await t.http().get('/jobs/sources').set(auth).expect(200);
      expect(sources.body).toEqual([{ key: 'demo', name: 'Dados de demonstração' }]);
    });

    it('recusa valores inválidos', async () => {
      await t.http().get('/feed?level=GURU').set(auth).expect(400);
      await t.http().get('/feed?withSalary=talvez').set(auth).expect(400);
    });

    it('também busca na lista de todas as vagas', async () => {
      const response = await t.http().get('/jobs?q=fictícia').set(auth).expect(200);

      expect(response.body.items.map((j: FeedItem) => j.company)).toEqual(['Nuvem Fictícia']);
    });
  });

  describe('salvar e candidatar-se', () => {
    const save = (id: string) => t.http().put(`/jobs/${id}/saved`).set(auth);
    const apply = (id: string) => t.http().put(`/jobs/${id}/applied`).set(auth);

    const events = () =>
      t.prisma.applicationEvent.findMany({
        orderBy: { occurredAt: 'asc' },
        select: { fromStage: true, toStage: true },
      });

    it('salva uma vez só e registra o evento', async () => {
      const { id } = await find('Programador Júnior');

      const first = (await save(id).expect(200)).body as JobApplication;
      const second = (await save(id).expect(200)).body as JobApplication;

      expect(first).toMatchObject({ stage: 'SAVED', appliedAt: null });
      expect(second.id).toBe(first.id);
      await expect(events()).resolves.toEqual([{ fromStage: null, toStage: 'SAVED' }]);
      expect((await find('Programador Júnior')).application?.stage).toBe('SAVED');
    });

    it('move a vaga salva para "aplicada" e registra o movimento', async () => {
      const { id } = await find('Programador Júnior');
      await save(id).expect(200);

      const applied = (await apply(id).expect(200)).body as JobApplication;

      expect(applied.stage).toBe('APPLIED');
      expect(applied.appliedAt).not.toBeNull();
      await expect(events()).resolves.toEqual([
        { fromStage: null, toStage: 'SAVED' },
        { fromStage: 'SAVED', toStage: 'APPLIED' },
      ]);
    });

    it('não volta uma candidatura que já avançou', async () => {
      const { id } = await find('Programador Júnior');
      await apply(id).expect(200);
      await t.prisma.application.updateMany({ data: { stage: 'INTERVIEW' } });

      await expect(apply(id).expect(200)).resolves.toMatchObject({
        body: { stage: 'INTERVIEW' },
      });
      await expect(save(id).expect(200)).resolves.toMatchObject({
        body: { stage: 'INTERVIEW' },
      });
      const removal = await t.http().delete(`/jobs/${id}/saved`).set(auth).expect(409);
      expect(removal.body.code).toBe('APPLICATION_IN_PROGRESS');
      await t.http().put(`/jobs/${id}/dismissed`).set(auth).expect(409);
    });

    it('remove uma vaga salva', async () => {
      const { id } = await find('Programador Júnior');
      await save(id).expect(200);

      await t.http().delete(`/jobs/${id}/saved`).set(auth).expect(204);

      expect((await detail(id)).application).toBeNull();
    });

    it('numera as posições de cada coluna, mesmo com pedidos simultâneos', async () => {
      const { items } = await feed();

      await Promise.all(items.slice(0, 4).map((item) => save(item.id).expect(200)));

      const rows = await t.prisma.application.findMany({ orderBy: { position: 'asc' } });
      expect(rows.map((row) => row.position)).toEqual([0, 1, 2, 3]);
    });

    it('mantém cada pessoa no próprio quadro', async () => {
      const { id } = await find('Programador Júnior');
      await save(id).expect(200);
      const other = await registerUser(t, 'outra@example.com');

      const seen = await t.http().get(`/jobs/${id}`).set(other.auth).expect(200);
      expect(seen.body.application).toBeNull();
      await t.http().delete(`/jobs/${id}/saved`).set(other.auth).expect(204);
      await expect(t.prisma.application.count({ where: { userId } })).resolves.toBe(1);
    });

    it('não deixa agir sobre vaga privada de outra pessoa', async () => {
      const [job] = await t.prisma.job.findMany({ take: 1 });
      await t.prisma.job.update({ where: { id: job!.id }, data: { isPublic: false } });

      await save(job!.id).expect(404);
      await apply(job!.id).expect(404);
    });
  });

  describe('descartar', () => {
    it('tira do feed, lista nas descartadas e permite restaurar', async () => {
      const { id, title } = await find('Programador Júnior');

      await t.http().put(`/jobs/${id}/dismissed`).set(auth).expect(204);

      expect(await titles('')).not.toContain(title);
      await expect(titles('&dismissed=true')).resolves.toEqual([title]);
      expect((await detail(id)).dismissed).toBe(true);

      await t.http().delete(`/jobs/${id}/dismissed`).set(auth).expect(204);
      expect(await titles('')).toContain(title);
    });

    it('remove a vaga salva ao descartar', async () => {
      const { id } = await find('Programador Júnior');
      await t.http().put(`/jobs/${id}/saved`).set(auth).expect(200);

      await t.http().put(`/jobs/${id}/dismissed`).set(auth).expect(204);

      await expect(t.prisma.application.count()).resolves.toBe(0);
    });

    it('salvar desfaz o descarte', async () => {
      const { id, title } = await find('Programador Júnior');
      await t.http().put(`/jobs/${id}/dismissed`).set(auth).expect(204);

      await t.http().put(`/jobs/${id}/saved`).set(auth).expect(200);

      expect(await titles('')).toContain(title);
    });
  });
});
