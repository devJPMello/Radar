import type { AgendaEvent } from '@radar/shared';

import type { Prisma } from '../generated/prisma/client';

export const AGENDA_EVENT_INCLUDE = {
  application: { select: { id: true, job: { select: { title: true, company: true } } } },
} satisfies Prisma.AgendaEventInclude;

type EventRow = Prisma.AgendaEventGetPayload<{ include: typeof AGENDA_EVENT_INCLUDE }>;

/** Uma coluna `date` chega e sai como meia-noite em UTC. */
export const toDate = (day: string): Date => new Date(`${day}T00:00:00.000Z`);
const toDay = (date: Date): string => date.toISOString().slice(0, 10);

export function toAgendaEvent(event: EventRow): AgendaEvent {
  const { application } = event;
  return {
    id: event.id,
    title: event.title,
    kind: event.kind,
    date: toDay(event.date),
    startTime: event.startTime,
    endTime: event.endTime,
    location: event.location,
    notes: event.notes,
    application: application && {
      id: application.id,
      jobTitle: application.job.title,
      company: application.job.company,
    },
  };
}
