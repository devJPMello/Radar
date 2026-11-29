/**
 * Candidaturas fictícias da conta de demonstração: uma em cada situação, com uma
 * parada o bastante para sugerir follow-up e histórico para o painel.
 */
import type { ApplicationStage, ClosedReason } from '@radar/shared';

import type { PrismaClient } from '../../src/generated/prisma/client';

const DAY_MS = 24 * 60 * 60 * 1000;
const SOURCE_KEY = 'demo';

interface DemoApplication {
  /** Identificador da vaga em `demo-jobs.ts`. */
  job: string;
  /** Etapas percorridas, com há quantos dias cada uma aconteceu. */
  path: [ApplicationStage, number][];
  notes?: string;
  recruiterName?: string;
  closedReason?: ClosedReason;
  nextStepInDays?: number;
}

const demoApplications: DemoApplication[] = [
  { job: 'frontend-junior', path: [['SAVED', 1]] },
  {
    job: 'sem-salario',
    path: [
      ['SAVED', 24],
      ['APPLIED', 21],
    ],
    notes: 'Candidatura enviada pelo site. Perguntar sobre a faixa salarial.',
  },
  { job: 'vaga-antiga', path: [['APPLIED', 6]] },
  {
    job: 'backend-junior',
    path: [
      ['APPLIED', 18],
      ['INTERVIEW', 9],
      ['TECHNICAL_TEST', 3],
    ],
    recruiterName: 'Pessoa Recrutadora Fictícia',
    notes: 'Teste: API de agendamentos em Node.js.',
    nextStepInDays: 4,
  },
  {
    job: 'node-pleno',
    path: [
      ['APPLIED', 33],
      ['INTERVIEW', 27],
      ['CLOSED', 15],
    ],
    closedReason: 'REJECTED',
  },
];

/** Só semeia um quadro vazio, para não desfazer o que a pessoa fez na demonstração. */
export async function seedDemoApplications(prisma: PrismaClient, userId: string): Promise<void> {
  if (await prisma.application.count({ where: { userId } })) return;

  const resume = await prisma.resumeVersion.findFirst({
    where: { userId, kind: 'BASE', status: 'CONFIRMED' },
    orderBy: { version: 'asc' },
    select: { id: true },
  });
  const ago = (days: number) => new Date(Date.now() - days * DAY_MS);
  const positions = new Map<ApplicationStage, number>();

  for (const demo of demoApplications) {
    const posting = await prisma.jobPosting.findFirst({
      where: { externalId: demo.job, source: { key: SOURCE_KEY } },
      select: { jobId: true },
    });
    if (!posting?.jobId) continue;

    const [stage, changedDaysAgo] = demo.path.at(-1)!;
    const sent = demo.path.find(([step]) => step === 'APPLIED');
    const position = positions.get(stage) ?? 0;
    positions.set(stage, position + 1);

    await prisma.application.create({
      data: {
        userId,
        jobId: posting.jobId,
        stage,
        position,
        stageChangedAt: ago(changedDaysAgo),
        appliedAt: sent ? ago(sent[1]) : null,
        resumeVersionId: sent ? (resume?.id ?? null) : null,
        nextStepAt: demo.nextStepInDays ? ago(-demo.nextStepInDays) : null,
        notes: demo.notes,
        recruiterName: demo.recruiterName,
        closedReason: demo.closedReason,
        createdAt: ago(demo.path[0]![1]),
        events: {
          create: demo.path.map(([toStage, days], index) => ({
            fromStage: demo.path[index - 1]?.[0] ?? null,
            toStage,
            occurredAt: ago(days),
          })),
        },
      },
    });
  }
}
