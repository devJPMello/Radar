/**
 * Compromissos fictícios da conta de demonstração, em datas próximas de hoje para
 * a agenda nunca abrir vazia.
 */
import type { AgendaEventKind } from '@radar/shared';

import type { PrismaClient } from '../../src/generated/prisma/client';

const DAY_MS = 24 * 60 * 60 * 1000;

interface DemoEvent {
  inDays: number;
  kind: AgendaEventKind;
  title: string;
  startTime?: string;
  endTime?: string;
  location?: string;
  notes?: string;
  /** Vaga de `demo-jobs.ts` cuja candidatura o compromisso acompanha. */
  job?: string;
}

const demoEvents: DemoEvent[] = [
  {
    inDays: -3,
    kind: 'MEETING',
    title: 'Revisão do currículo com mentoria',
    startTime: '19:00',
    endTime: '19:45',
  },
  {
    inDays: 0,
    kind: 'MEETING',
    title: 'Reunião de alinhamento com a mentoria',
    startTime: '18:30',
    endTime: '19:00',
    location: 'https://meet.example.com/mentoria',
  },
  {
    inDays: 2,
    kind: 'INTERVIEW',
    title: 'Entrevista com o time de front-end',
    startTime: '10:00',
    endTime: '11:00',
    location: 'https://meet.example.com/entrevista',
    notes: 'Revisar o projeto de agendamentos antes.',
    job: 'vaga-antiga',
  },
  {
    inDays: 4,
    kind: 'DEADLINE',
    title: 'Entregar o teste técnico',
    job: 'backend-junior',
  },
  {
    inDays: 11,
    kind: 'OTHER',
    title: 'Evento de carreira em tecnologia',
    location: 'Auditório fictício',
  },
];

/** Só semeia uma agenda vazia. */
export async function seedDemoAgenda(prisma: PrismaClient, userId: string): Promise<void> {
  if (await prisma.agendaEvent.count({ where: { userId } })) return;

  const today = Date.now();
  for (const { inDays, job, ...event } of demoEvents) {
    const application = job
      ? await prisma.application.findFirst({
          where: {
            userId,
            job: { postings: { some: { externalId: job, source: { key: 'demo' } } } },
          },
          select: { id: true },
        })
      : null;
    const day = new Date(today + inDays * DAY_MS).toISOString().slice(0, 10);

    await prisma.agendaEvent.create({
      data: {
        ...event,
        userId,
        applicationId: application?.id ?? null,
        date: new Date(`${day}T00:00:00.000Z`),
      },
    });
  }
}
