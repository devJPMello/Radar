import type { ManualSubmission } from '@radar/shared';

import { githubIssue, JOB_BODY } from './fixtures/sources';
import { createTestApp, registerUser, type TestApp, waitFor } from './helpers/app';
import { jsonResponse } from './helpers/fake-source-http';

const pasted = {
  url: 'https://careers.example.com/vagas/123?utm_source=newsletter',
  title: 'Desenvolvedor Back-end Júnior',
  company: 'Acme',
  description: JOB_BODY,
};

describe('cadastro manual de vagas', () => {
  let t: TestApp;
  let owner: Awaited<ReturnType<typeof registerUser>>;
  let other: Awaited<ReturnType<typeof registerUser>>;

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await t.reset();
    t.ai.isConfigured = false;
    owner = await registerUser(t, 'dona@example.com');
    other = await registerUser(t, 'outra@example.com');
  });
  afterAll(() => t.close());

  const submit = (auth: { Authorization: string }, body: object) =>
    t.http().post('/jobs/manual').set(auth).send(body);

  const submitAndWait = async (auth: { Authorization: string }, body: object) => {
    const response = await submit(auth, body).expect(202);
    const { id } = response.body as ManualSubmission;
    return waitFor(
      async () =>
        (await t.http().get(`/jobs/manual/${id}`).set(auth).expect(200)).body as ManualSubmission,
      (current) => current.status === 'COMPLETED',
    );
  };

  it('cria uma vaga privada a partir do texto colado', async () => {
    const { jobId, id } = await submitAndWait(owner.auth, pasted);

    const detail = await t.http().get(`/jobs/${jobId!}`).set(owner.auth).expect(200);
    expect(detail.body).toMatchObject({
      title: pasted.title,
      company: 'Acme',
      url: 'https://careers.example.com/vagas/123',
      sources: [{ key: 'manual' }],
    });

    await t.http().get(`/jobs/${jobId!}`).set(other.auth).expect(404);
    await t.http().get(`/jobs/manual/${id}`).set(other.auth).expect(404);
    const list = await t.http().get('/jobs').set(other.auth).expect(200);
    expect(list.body.total).toBe(0);
    // O Radar não visita o site.
    expect(t.sources.requests).toEqual([]);
  });

  it('não mistura os cadastros privados de pessoas diferentes', async () => {
    const first = await submitAndWait(owner.auth, pasted);
    const second = await submitAndWait(other.auth, pasted);

    expect(second.jobId).not.toBe(first.jobId);
  });

  it('reconhece o link que a própria pessoa já cadastrou', async () => {
    const first = await submitAndWait(owner.auth, pasted);

    const again = await submit(owner.auth, { url: pasted.url }).expect(202);

    expect(again.body).toEqual(first);
    await expect(t.prisma.job.count()).resolves.toBe(1);
  });

  it('não muda a data nem reprocessa quando o mesmo texto é reenviado', async () => {
    const first = await submitAndWait(owner.auth, pasted);
    const before = await t.prisma.job.findUniqueOrThrow({ where: { id: first.jobId! } });

    const again = await submit(owner.auth, pasted).expect(202);

    expect(again.body).toEqual(first);
    await expect(t.prisma.job.findUniqueOrThrow({ where: { id: first.jobId! } })).resolves.toEqual(
      before,
    );
  });

  it('responde pronto para um link público ainda em reprocessamento', async () => {
    const { jobId } = await submitAndWait(owner.auth, pasted);
    // Vira uma publicação de fonte pública com conteúdo novo ainda não processado.
    await t.prisma.jobPosting.updateMany({ data: { submittedById: null, contentHash: 'novo' } });

    const response = await submit(other.auth, { url: pasted.url }).expect(202);

    expect(response.body).toMatchObject({ status: 'COMPLETED', jobId });
  });

  it('atualiza o próprio cadastro quando o texto muda', async () => {
    const first = await submitAndWait(owner.auth, pasted);

    await submitAndWait(owner.auth, { ...pasted, description: `${JOB_BODY}\n- Kubernetes` });

    const detail = await t.http().get(`/jobs/${first.jobId!}`).set(owner.auth).expect(200);
    expect(detail.body.description).toContain('Kubernetes');
    await expect(t.prisma.job.count()).resolves.toBe(1);
  });

  it('lê uma issue do GitHub pela API oficial', async () => {
    const url = 'https://github.com/exemplo/vagas/issues/7';
    t.sources.on('/repos/exemplo/vagas/issues/7', () =>
      jsonResponse(githubIssue({ number: 7, html_url: url })),
    );

    const { jobId } = await submitAndWait(owner.auth, { url });

    const detail = await t.http().get(`/jobs/${jobId!}`).set(owner.auth).expect(200);
    expect(detail.body).toMatchObject({ company: 'Acme', url });
    expect(t.sources.requests.map((request) => request.hostname)).toEqual(['api.github.com']);
  });

  it.each([
    'https://www.linkedin.com/jobs/view/123',
    'https://careers.example.com/vagas/123',
    'http://169.254.169.254/latest/meta-data',
    'https://github.com/exemplo/vagas/issues/404',
  ])('pede os dados em vez de ler %s', async (url) => {
    const response = await submit(owner.auth, { url }).expect(422);

    expect(response.body.code).toBe('MANUAL_DETAILS_REQUIRED');
    expect(t.sources.requests.every((request) => request.hostname === 'api.github.com')).toBe(true);
  });

  it.each([
    ['um endereço que não é web', { url: 'file:///etc/passwd' }],
    ['uma descrição curta demais', { ...pasted, description: 'curta' }],
  ])('recusa %s', async (_name, body) => {
    await submit(owner.auth, body).expect(400);
  });

  describe('encontro com as fontes públicas', () => {
    const publicIssue = githubIssue();

    const collectPublicIssue = async () => {
      t.sources.on('/repos/frontendbr/', () => jsonResponse([publicIssue]));
      const source = await t.prisma.source.findUniqueOrThrow({
        where: { key: 'github:frontendbr/vagas' },
      });
      await t.prisma.user.update({ where: { id: owner.userId }, data: { role: 'ADMIN' } });
      const login = await t
        .http()
        .post('/auth/login')
        .send({ email: 'dona@example.com', password: 'senha-bem-grande' });
      await t
        .http()
        .post(`/sources/${source.id}/runs`)
        .set('Authorization', `Bearer ${login.body.accessToken as string}`)
        .expect(202);
      await waitFor(
        () =>
          t.prisma.jobPosting.findFirst({
            where: { sourceId: source.id, jobId: { not: null } },
          }),
        (posting) => posting !== null,
      );
    };

    it('liga o cadastro à vaga pública que já existe', async () => {
      await collectPublicIssue();

      const known = await submit(owner.auth, { url: publicIssue.html_url }).expect(202);
      const similar = await submitAndWait(other.auth, pasted);

      await expect(t.prisma.job.count()).resolves.toBe(1);
      expect(similar.jobId).toBe(known.body.jobId);
    });

    it('troca o texto colado pelo público quando a vaga aparece numa fonte', async () => {
      const mine = await submitAndWait(owner.auth, {
        ...pasted,
        description: `${JOB_BODY}\nAnotação pessoal: falar com a Joana.`,
      });

      await collectPublicIssue();

      await expect(t.prisma.job.count()).resolves.toBe(1);
      const detail = await t.http().get(`/jobs/${mine.jobId!}`).set(other.auth).expect(200);
      expect(detail.body.description).not.toContain('Joana');
      expect(detail.body.sources.map((s: { key: string }) => s.key)).toEqual([
        'github:frontendbr/vagas',
      ]);
    });
  });
});
