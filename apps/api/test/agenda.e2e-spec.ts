import type { Agenda, AgendaEvent, AgendaEventInput } from '@radar/shared';

import { seedDemoJobs } from '../prisma/seed-data/seed-demo-jobs';
import { createTestApp, registerUser, type TestApp, waitForQueues } from './helpers/app';

const interview: AgendaEventInput = {
  title: 'Entrevista com o time',
  kind: 'INTERVIEW',
  date: '2026-12-02',
  startTime: '14:00',
  endTime: '15:00',
  location: 'https://meet.example.com/sala',
  notes: 'Levar perguntas.',
  applicationId: null,
};

describe('agenda', () => {
  let t: TestApp;
  let auth: { Authorization: string };

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await waitForQueues(t);
    await t.reset();
    t.ai.isConfigured = false;
    ({ auth } = await registerUser(t));
  });
  afterAll(() => t.close());

  const create = async (input: Partial<AgendaEventInput> = {}, as = auth) =>
    (
      await t
        .http()
        .post('/agenda')
        .set(as)
        .send({ ...interview, ...input })
        .expect(201)
    ).body as AgendaEvent;

  const list = async (from: string, to: string, as = auth) =>
    ((await t.http().get('/agenda').query({ from, to }).set(as).expect(200)).body as Agenda).items;

  const saveApplication = async () => {
    await seedDemoJobs(t.prisma);
    const job = await t.prisma.job.findFirstOrThrow({ orderBy: { title: 'asc' } });
    const response = await t.http().put(`/jobs/${job.id}/saved`).set(auth).expect(200);
    return { id: response.body.id as string, job };
  };

  it('exige uma sessão', async () => {
    await t.http().get('/agenda?from=2026-12-01&to=2026-12-31').expect(401);
    await t.http().post('/agenda').send(interview).expect(401);
  });

  it('marca um compromisso e devolve a data e os horários como vieram', async () => {
    const created = await create({ notes: '  ' });

    expect(created).toEqual({
      id: expect.any(String),
      title: 'Entrevista com o time',
      kind: 'INTERVIEW',
      date: '2026-12-02',
      startTime: '14:00',
      endTime: '15:00',
      location: 'https://meet.example.com/sala',
      // Texto em branco apaga o campo.
      notes: null,
      application: null,
    });
    expect(await list('2026-12-02', '2026-12-02')).toEqual([created]);
  });

  it('lista o intervalo, incluindo as pontas, com o dia todo antes dos horários', async () => {
    await create({ title: 'tarde' });
    await create({ title: 'dia todo', startTime: null, endTime: null });
    await create({ title: 'manhã', startTime: '09:00', endTime: null });
    await create({ title: 'véspera', date: '2026-12-01' });
    await create({ title: 'fora', date: '2026-12-04' });

    const items = await list('2026-12-01', '2026-12-03');

    expect(items.map((event) => event.title)).toEqual(['véspera', 'dia todo', 'manhã', 'tarde']);
  });

  it.each([
    ['título vazio', { title: '  ' }, 'title'],
    ['dia que não existe', { date: '2026-02-30' }, 'date'],
    ['horário inválido', { startTime: '25:00' }, 'startTime'],
    ['término sem início', { startTime: null }, 'startTime'],
    ['término antes do início', { endTime: '13:00' }, 'endTime'],
    ['campo desconhecido', { userId: 'x' }, ''],
  ])('recusa %s', async (_name, change, path) => {
    const { body } = await t
      .http()
      .post('/agenda')
      .set(auth)
      .send({ ...interview, ...change })
      .expect(400);

    expect(body.code).toBe('VALIDATION_FAILED');
    expect(body.details.map((issue: { path: string }) => issue.path)).toContain(path);
  });

  it.each([
    'from=2026-12-31&to=2026-12-01',
    'from=2025-01-01&to=2026-12-31',
    'from=ontem&to=2026-12-31',
    'from=2026-12-01',
  ])('recusa a consulta %s', async (query) => {
    await t.http().get(`/agenda?${query}`).set(auth).expect(400);
  });

  it('altera e desmarca', async () => {
    const { id } = await create();

    const { body } = await t
      .http()
      .put(`/agenda/${id}`)
      .set(auth)
      .send({ ...interview, date: '2026-12-09', startTime: null, endTime: null, location: null })
      .expect(200);

    expect(body).toMatchObject({ date: '2026-12-09', startTime: null, location: null });
    await t.http().delete(`/agenda/${id}`).set(auth).expect(204);
    expect(await list('2026-12-01', '2026-12-31')).toEqual([]);
    await t.http().delete(`/agenda/${id}`).set(auth).expect(404);
  });

  it('liga a uma candidatura e sobrevive à remoção dela', async () => {
    const { id: applicationId, job } = await saveApplication();

    const created = await create({ applicationId });
    expect(created.application).toEqual({
      id: applicationId,
      jobTitle: job.title,
      company: job.company,
    });

    await t.http().delete(`/applications/${applicationId}`).set(auth).expect(204);

    const [kept] = await list('2026-12-01', '2026-12-31');
    expect(kept).toMatchObject({ id: created.id, application: null });
  });

  it('não deixa um usuário ver, mudar ou apagar o que é de outro', async () => {
    const { id: applicationId } = await saveApplication();
    const { id } = await create();
    const { auth: other } = await registerUser(t, 'outra@example.com');

    expect(await list('2026-12-01', '2026-12-31', other)).toEqual([]);
    await t.http().put(`/agenda/${id}`).set(other).send(interview).expect(404);
    await t.http().delete(`/agenda/${id}`).set(other).expect(404);
    // Nem ligar um compromisso à candidatura de outra pessoa.
    await t
      .http()
      .post('/agenda')
      .set(other)
      .send({ ...interview, applicationId })
      .expect(404);
    expect(await list('2026-12-01', '2026-12-31')).toHaveLength(1);
  });
});
