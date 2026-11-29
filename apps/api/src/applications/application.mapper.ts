import type { ApplicationCard, ApplicationDetail } from '@radar/shared';

import type { Prisma } from '../generated/prisma/client';
import { followUpSuggestion } from './application-rules';

export const CARD_INCLUDE = {
  job: { select: { id: true, title: true, company: true, url: true, closedAt: true } },
  resumeVersion: { select: { id: true, version: true, kind: true } },
} satisfies Prisma.ApplicationInclude;

export const DETAIL_INCLUDE = {
  ...CARD_INCLUDE,
  events: { orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }] },
} satisfies Prisma.ApplicationInclude;

type CardRow = Prisma.ApplicationGetPayload<{ include: typeof CARD_INCLUDE }>;
type DetailRow = Prisma.ApplicationGetPayload<{ include: typeof DETAIL_INCLUDE }>;

const iso = (date: Date | null) => date?.toISOString() ?? null;

export function toCard(row: CardRow, now = new Date()): ApplicationCard {
  return {
    id: row.id,
    stage: row.stage,
    position: row.position,
    stageChangedAt: row.stageChangedAt.toISOString(),
    appliedAt: iso(row.appliedAt),
    nextStepAt: iso(row.nextStepAt),
    closedReason: row.closedReason,
    followUp: followUpSuggestion(row, now),
    resumeVersion: row.resumeVersion,
    job: { ...row.job, closedAt: iso(row.job.closedAt) },
  };
}

export function toDetail(row: DetailRow): ApplicationDetail {
  return {
    ...toCard(row),
    notes: row.notes,
    recruiterName: row.recruiterName,
    recruiterContact: row.recruiterContact,
    events: row.events.map((event) => ({
      id: event.id,
      fromStage: event.fromStage,
      toStage: event.toStage,
      occurredAt: event.occurredAt.toISOString(),
    })),
  };
}
