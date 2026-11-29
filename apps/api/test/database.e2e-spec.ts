import { randomUUID } from 'node:crypto';

import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient } from '../src/generated/prisma/client';

/** Garantias que vivem no banco, não no código da aplicação. */
describe('banco de dados', () => {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });

  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE users, jobs, sources CASCADE`;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  const createUser = () =>
    prisma.user.create({
      data: { email: `${randomUUID()}@example.com`, passwordHash: 'x', name: 'Teste' },
    });

  const createJob = () =>
    prisma.job.create({
      data: {
        title: 'Dev Júnior',
        normalizedTitle: 'dev junior',
        description: 'Vaga de exemplo',
        url: 'https://example.com/vaga',
        contentHash: randomUUID(),
        publishedAt: new Date(),
      },
    });

  const createResume = (userId: string, version = 1) =>
    prisma.resumeVersion.create({
      data: { userId, version, kind: 'BASE', content: {}, contentHash: randomUUID() },
    });

  describe('pgvector', () => {
    it('indexa as colunas de embedding com HNSW e distância de cosseno', async () => {
      const indexes = await prisma.$queryRaw<{ indexname: string; indexdef: string }[]>`
        SELECT indexname, indexdef FROM pg_indexes
        WHERE indexname LIKE '%_embedding_hnsw_idx'
        ORDER BY indexname`;

      expect(indexes.map((index) => index.indexname)).toEqual([
        'jobs_embedding_hnsw_idx',
        'profiles_embedding_hnsw_idx',
      ]);
      for (const { indexdef } of indexes) {
        expect(indexdef).toContain('USING hnsw (embedding vector_cosine_ops)');
      }
    });

    it('ordena vagas por similaridade', async () => {
      const near = await createJob();
      const far = await createJob();
      const vector = (first: number, second: number) =>
        JSON.stringify([first, second, ...Array<number>(1534).fill(0)]);

      await prisma.$executeRaw`UPDATE jobs SET embedding = ${vector(1, 0)}::vector WHERE id = ${near.id}::uuid`;
      await prisma.$executeRaw`UPDATE jobs SET embedding = ${vector(0, 1)}::vector WHERE id = ${far.id}::uuid`;

      const ranked = await prisma.$queryRaw<{ id: string }[]>`
        SELECT id FROM jobs ORDER BY embedding <=> ${vector(0.9, 0.1)}::vector`;

      expect(ranked.map((row) => row.id)).toEqual([near.id, far.id]);
    });
  });

  describe('regras de integridade', () => {
    it('não aceita e-mail com letras maiúsculas', async () => {
      await expect(
        prisma.user.create({
          data: { email: 'Maiusculo@example.com', passwordHash: 'x', name: 'Teste' },
        }),
      ).rejects.toThrow(/users_email_lowercase_check/);
    });

    it('não aceita score fora de 0 a 100', async () => {
      const user = await createUser();
      const job = await createJob();

      await expect(
        prisma.match.create({
          data: {
            userId: user.id,
            jobId: job.id,
            score: 101,
            isEligible: true,
            scoringVersion: 'v1',
          },
        }),
      ).rejects.toThrow(/matches_score_check/);
    });

    it('não deixa uma candidatura usar o currículo de outro usuário', async () => {
      const owner = await createUser();
      const intruder = await createUser();
      const resume = await createResume(owner.id);
      const job = await createJob();

      await expect(
        prisma.application.create({
          data: { userId: intruder.id, jobId: job.id, resumeVersionId: resume.id, position: 0 },
        }),
      ).rejects.toThrow(/Foreign key constraint/);
    });

    it('não deixa aceitar uma sugestão bloqueada', async () => {
      const user = await createUser();
      const job = await createJob();
      const resume = await createResume(user.id);
      const tailoring = await prisma.resumeTailoring.create({
        data: {
          userId: user.id,
          jobId: job.id,
          baseVersionId: resume.id,
          jobContentHash: job.contentHash,
          promptVersion: 'v1',
        },
      });

      await expect(
        prisma.tailoringSuggestion.create({
          data: {
            tailoringId: tailoring.id,
            position: 0,
            section: 'SKILLS',
            targetPath: 'skills',
            suggestedValue: ['Kubernetes'],
            isBlocked: true,
            decision: 'ACCEPTED',
          },
        }),
      ).rejects.toThrow(/tailoring_suggestions_blocked_check/);
    });

    it('protege a vaga que tem candidatura', async () => {
      const user = await createUser();
      const job = await createJob();
      await prisma.application.create({ data: { userId: user.id, jobId: job.id, position: 0 } });

      await expect(prisma.job.delete({ where: { id: job.id } })).rejects.toThrow(
        /Foreign key constraint/,
      );
    });

    it('apaga todos os dados pessoais junto com a conta', async () => {
      const user = await createUser();
      const job = await createJob();
      const upload = await prisma.resumeUpload.create({
        data: { userId: user.id, fileName: 'cv.pdf', sizeBytes: 10, sha256: 'abc' },
      });
      const base = await prisma.resumeVersion.create({
        data: {
          userId: user.id,
          version: 1,
          kind: 'BASE',
          content: {},
          contentHash: 'base',
          uploadId: upload.id,
        },
      });
      const tailored = await prisma.resumeVersion.create({
        data: {
          userId: user.id,
          version: 2,
          kind: 'TAILORED',
          content: {},
          contentHash: 'tailored',
          parentId: base.id,
          jobId: job.id,
        },
      });
      await prisma.resumeTailoring.create({
        data: {
          userId: user.id,
          jobId: job.id,
          baseVersionId: base.id,
          resultVersionId: tailored.id,
          jobContentHash: job.contentHash,
          promptVersion: 'v1',
        },
      });
      await prisma.application.create({
        data: {
          userId: user.id,
          jobId: job.id,
          resumeVersionId: tailored.id,
          position: 0,
          events: { create: { toStage: 'SAVED' } },
        },
      });

      await prisma.user.delete({ where: { id: user.id } });

      await expect(
        Promise.all([
          prisma.resumeUpload.count(),
          prisma.resumeVersion.count(),
          prisma.resumeTailoring.count(),
          prisma.application.count(),
          prisma.applicationEvent.count(),
          prisma.job.count(),
        ]),
      ).resolves.toEqual([0, 0, 0, 0, 0, 1]);
    });
  });
});
