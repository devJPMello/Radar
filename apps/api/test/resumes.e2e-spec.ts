import { Writable } from 'node:stream';

import type { Profile, ResumeUpload, ResumeVersion } from '@radar/shared';

import { AiError } from '../src/ai/ai.errors';
import { extractionFixture } from './fixtures/extraction';
import { createTestApp, registerUser, type TestApp, waitFor } from './helpers/app';
import { createPdf } from './helpers/pdf';

const pdf = createPdf([
  'Marina Teste da Silva',
  'marina.teste@example.com  (11) 90000-0000',
  'Desenvolvedora Full Stack Junior',
  'Empresa Ficticia - Estagiaria de Desenvolvimento - 02/2025 ate o momento',
  'Habilidades: TypeScript, React, Node.js',
]);

/** Trechos do currículo que jamais podem aparecer em logs. */
const PRIVATE_MARKERS = [
  'Marina',
  'marina.teste',
  '90000-0000',
  'Empresa Fict',
  'Faculdade Exemplo',
];

const preferences = {
  stack: ['React'],
  levels: ['JUNIOR'],
  workModels: ['REMOTE'],
  contractTypes: ['CLT'],
  acceptsEnglish: false,
  minSalary: 4000,
};

describe('currículo e perfil', () => {
  let t: TestApp;
  let logs = '';
  let auth: { Authorization: string };

  beforeAll(async () => {
    const logStream = new Writable({
      write(chunk: Buffer, _encoding, callback) {
        logs += chunk.toString();
        callback();
      },
    });
    t = await createTestApp({ logStream });
  });
  beforeEach(async () => {
    await t.reset();
    t.ai.responses = [extractionFixture];
    ({ auth } = await registerUser(t));
  });
  afterAll(() => t.close());

  const upload = (file = pdf, name = 'currículo.pdf') =>
    t.http().post('/resumes/uploads').set(auth).attach('file', file, name);

  const finished = (id: string) =>
    waitFor(
      async () =>
        (await t.http().get(`/resumes/uploads/${id}`).set(auth).expect(200)).body as ResumeUpload,
      (current) => current.status !== 'PENDING',
    );

  const uploadAndExtract = async () => {
    const response = await upload().expect(202);
    return finished((response.body as ResumeUpload).id);
  };

  const getVersion = async (id: string) =>
    (await t.http().get(`/resumes/versions/${id}`).set(auth).expect(200)).body as ResumeVersion;

  const getProfile = async () =>
    (await t.http().get('/profile').set(auth).expect(200)).body as Profile;

  describe('upload e leitura', () => {
    it('gera um rascunho estruturado a partir do PDF', async () => {
      const response = await upload().expect(202);
      expect(response.body).toMatchObject({ status: 'PENDING', fileName: 'currículo.pdf' });

      const done = await finished((response.body as ResumeUpload).id);
      expect(done.status).toBe('COMPLETED');

      const version = await getVersion(done.resumeVersionId!);
      expect(version).toMatchObject({ version: 1, kind: 'BASE', status: 'DRAFT' });
      expect(version.content.experiences[0]).toMatchObject({
        id: 'exp-1',
        company: 'Empresa Fictícia',
      });
      expect(t.ai.jsonRequests[0]?.prompt).toContain('Marina Teste da Silva');
    });

    it('registra os tokens usados', async () => {
      await uploadAndExtract();

      await expect(t.prisma.aiUsage.findMany()).resolves.toEqual([
        expect.objectContaining({
          operation: 'RESUME_EXTRACTION',
          inputTokens: 100,
          outputTokens: 20,
          succeeded: true,
        }),
      ]);
    });

    it('não envia o mesmo arquivo à IA duas vezes', async () => {
      const first = await uploadAndExtract();
      const second = await upload().expect(202);

      expect(second.body.id).toBe(first.id);
      expect(t.ai.jsonRequests).toHaveLength(1);
    });

    it('marca a falha depois de duas respostas inválidas e permite reenviar', async () => {
      t.ai.responses = ['isto não é JSON'];
      const failed = await uploadAndExtract();

      expect(failed).toMatchObject({
        status: 'FAILED',
        failureReason: 'AI_INVALID_RESPONSE',
        resumeVersionId: null,
      });
      expect(t.ai.jsonRequests).toHaveLength(2);

      t.ai.responses = [extractionFixture];
      const retried = await uploadAndExtract();
      expect(retried).toMatchObject({ id: failed.id, status: 'COMPLETED', failureReason: null });
    });

    it('recusa documentos que não são currículo', async () => {
      t.ai.responses = [{ ...extractionFixture, isResume: false }];

      await expect(uploadAndExtract()).resolves.toMatchObject({
        status: 'FAILED',
        failureReason: 'NOT_A_RESUME',
      });
    });

    it('informa quando o limite diário de tokens acabou', async () => {
      await t.prisma.aiUsage.create({
        data: {
          operation: 'EMBEDDING',
          provider: 'fake',
          model: 'fake',
          inputTokens: 100_000,
          outputTokens: 0,
          succeeded: true,
        },
      });

      await expect(uploadAndExtract()).resolves.toMatchObject({
        status: 'FAILED',
        failureReason: 'AI_DAILY_LIMIT_REACHED',
      });
      expect(t.ai.jsonRequests).toHaveLength(0);
    });

    it.each([
      ['um arquivo que não é PDF', Buffer.from('texto qualquer'), 400, 'PDF_REQUIRED'],
      ['um PDF sem texto', createPdf([]), 422, 'PDF_WITHOUT_TEXT'],
      ['um PDF corrompido', Buffer.from('%PDF-1.4 lixo'), 422, 'PDF_UNREADABLE'],
      ['um arquivo grande demais', Buffer.alloc(6 * 1024 * 1024), 413, 'PAYLOAD_TOO_LARGE'],
    ])('recusa %s', async (_name, file, status, code) => {
      const response = await upload(file).expect(status);

      expect(response.body.code).toBe(code);
      expect(t.ai.jsonRequests).toHaveLength(0);
    });

    it('recusa o envio sem provedor de IA', async () => {
      t.ai.isConfigured = false;

      const response = await upload().expect(503);
      expect(response.body.code).toBe('AI_NOT_CONFIGURED');
    });
  });

  describe('conferência pelo usuário', () => {
    let draftId: string;

    beforeEach(async () => {
      draftId = (await uploadAndExtract()).resumeVersionId!;
    });

    it('permite corrigir o rascunho antes de confirmar', async () => {
      const draft = await getVersion(draftId);
      const content = { ...draft.content, skills: [...draft.content.skills, 'PostgreSQL'] };

      await t.http().put(`/resumes/versions/${draftId}`).set(auth).send({ content }).expect(200);
      await t.http().get('/resumes/base').set(auth).expect(404);

      await t.http().post(`/resumes/versions/${draftId}/confirm`).set(auth).expect(200);
      const base = await t.http().get('/resumes/base').set(auth).expect(200);

      expect(base.body).toMatchObject({ id: draftId, status: 'CONFIRMED' });
      expect(base.body.content.skills).toContain('PostgreSQL');
    });

    it('mantém a versão confirmada imutável', async () => {
      const { content } = await getVersion(draftId);
      await t.http().post(`/resumes/versions/${draftId}/confirm`).set(auth).expect(200);

      const edit = await t
        .http()
        .put(`/resumes/versions/${draftId}`)
        .set(auth)
        .send({ content })
        .expect(409);
      expect(edit.body.code).toBe('RESUME_NOT_EDITABLE');
      await t.http().post(`/resumes/versions/${draftId}/confirm`).set(auth).expect(409);
    });

    it('cria uma nova versão ao revisar', async () => {
      await t.http().post(`/resumes/versions/${draftId}/confirm`).set(auth).expect(200);

      const revision = await t
        .http()
        .post(`/resumes/versions/${draftId}/revisions`)
        .set(auth)
        .expect(201);
      expect(revision.body).toMatchObject({ version: 2, status: 'DRAFT', parentId: draftId });

      const list = await t.http().get('/resumes/versions?pageSize=1').set(auth).expect(200);
      expect(list.body).toMatchObject({ total: 2, page: 1, pageSize: 1 });
      expect(list.body.items).toHaveLength(1);
      expect(list.body.items[0]).not.toHaveProperty('content');
    });

    it('valida o conteúdo corrigido', async () => {
      const { content } = await getVersion(draftId);
      const invalid = {
        ...content,
        experiences: [{ ...content.experiences[0], startDate: 'ontem' }],
      };

      const response = await t
        .http()
        .put(`/resumes/versions/${draftId}`)
        .set(auth)
        .send({ content: invalid })
        .expect(400);
      expect(response.body.details[0].path).toBe('content.experiences.0.startDate');
    });

    it('esconde o currículo de outros usuários', async () => {
      const intruder = await registerUser(t, 'intruso@example.com');
      const [uploadRow] = await t.prisma.resumeUpload.findMany();
      const { content } = await getVersion(draftId);
      const as = intruder.auth;

      await t.http().get(`/resumes/versions/${draftId}`).set(as).expect(404);
      await t.http().put(`/resumes/versions/${draftId}`).set(as).send({ content }).expect(404);
      await t.http().post(`/resumes/versions/${draftId}/confirm`).set(as).expect(404);
      await t.http().post(`/resumes/versions/${draftId}/revisions`).set(as).expect(404);
      await t.http().get(`/resumes/uploads/${uploadRow!.id}`).set(as).expect(404);
      const list = await t.http().get('/resumes/versions').set(as).expect(200);
      expect(list.body.total).toBe(0);
    });
  });

  describe('perfil', () => {
    it('começa vazio', async () => {
      await expect(getProfile()).resolves.toEqual({
        preferences: null,
        baseResume: null,
        embeddingStatus: 'MISSING_DATA',
      });
    });

    it('salva as preferências', async () => {
      const response = await t
        .http()
        .put('/profile/preferences')
        .set(auth)
        .send(preferences)
        .expect(200);

      expect(response.body.preferences).toEqual(preferences);
    });

    it('recusa preferências inválidas', async () => {
      await t
        .http()
        .put('/profile/preferences')
        .set(auth)
        .send({ ...preferences, levels: ['SENIOR'] })
        .expect(400);
    });

    it('gera o embedding quando há currículo e preferências, só quando algo muda', async () => {
      const draftId = (await uploadAndExtract()).resumeVersionId!;
      await t.http().post(`/resumes/versions/${draftId}/confirm`).set(auth).expect(200);
      await t.http().put('/profile/preferences').set(auth).send(preferences).expect(200);

      await waitFor(getProfile, (profile) => profile.embeddingStatus === 'READY');
      const calls = t.ai.embeddedTexts.length;
      expect(t.ai.embeddedTexts.at(-1)).not.toContain('Marina');

      const [row] = await t.prisma.$queryRaw<{ dimensions: number; model: string }[]>`
        SELECT vector_dims(embedding) AS dimensions, embedding_model AS model FROM profiles`;
      expect(row).toEqual({ dimensions: 1536, model: 'fake:fake-embedding' });

      // Salvar o mesmo conteúdo não gera nova chamada.
      await t.http().put('/profile/preferences').set(auth).send(preferences).expect(200);
      await new Promise((resolve) => setTimeout(resolve, 500));
      expect(t.ai.embeddedTexts).toHaveLength(calls);

      await t
        .http()
        .put('/profile/preferences')
        .set(auth)
        .send({ ...preferences, stack: ['Vue'] })
        .expect(200);
      await waitFor(
        () => Promise.resolve(t.ai.embeddedTexts.length),
        (length) => length > calls,
      );
    });
  });

  describe('privacidade', () => {
    it('não escreve dados do currículo nos logs, nem quando algo falha', async () => {
      logs = '';
      // Resposta inválida que repete o currículo e erro do provedor que o ecoa.
      t.ai.responses = [`{"nome": "Marina Teste da Silva", quebrado`];
      await uploadAndExtract();

      t.ai.responses = [
        Object.assign(new AiError('AI_PROVIDER_ERROR'), { message: 'Marina Teste da Silva' }),
      ];
      await uploadAndExtract();

      t.ai.responses = [new Error('falha ao ler marina.teste@example.com')];
      const response = await upload(createPdf([...Array(6).fill('Marina Teste da Silva')]));
      await waitFor(
        () => Promise.resolve(logs),
        (text) => text.includes(response.body.id as string) && text.includes('Falha na leitura'),
      );

      t.ai.responses = [extractionFixture];
      const draftId = (await uploadAndExtract()).resumeVersionId!;
      await getVersion(draftId);
      await t
        .http()
        .put(`/resumes/versions/${draftId}`)
        .set(auth)
        .set('Content-Type', 'application/json')
        .send('{"content": "Marina Teste da Silva",,}')
        .expect(400);

      // Garante que os logs foram de fato capturados.
      expect(logs).toContain('/resumes/uploads');
      expect(logs).toContain('Chamada de IA');
      for (const marker of PRIVATE_MARKERS) expect(logs).not.toContain(marker);
      expect(logs).not.toContain('senha-bem-grande');
      expect(logs).not.toContain(auth.Authorization.slice(7));
    });
  });
});
