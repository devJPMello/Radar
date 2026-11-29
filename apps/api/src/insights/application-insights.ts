import {
  type ApplicationStage,
  applicationStageSchema,
  type FunnelStep,
  funnelStepSchema,
  type Insights,
} from '@radar/shared';

import { followUpSuggestion, type FollowUpInput } from '../applications/application-rules';

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKS = 8;

const STEP_OF: Partial<Record<ApplicationStage, FunnelStep>> = {
  SAVED: 'SAVED',
  APPLIED: 'APPLIED',
  INTERVIEW: 'IN_PROCESS',
  TECHNICAL_TEST: 'IN_PROCESS',
  OFFER: 'OFFER',
};

const STEPS = funnelStepSchema.options;
const level = (stage: ApplicationStage) => {
  const step = STEP_OF[stage];
  return step ? STEPS.indexOf(step) : null;
};
const SENT = STEPS.indexOf('APPLIED');
const ADVANCED = STEPS.indexOf('IN_PROCESS');

export interface ApplicationHistory extends FollowUpInput {
  appliedAt: Date | null;
  /** Em ordem cronológica. */
  events: { toStage: ApplicationStage; occurredAt: Date }[];
}

/**
 * Até onde a candidatura chegou: a última etapa antes de encerrar. Usar a última,
 * e não a maior, faz um cartão arrastado por engano e devolvido não contar.
 */
export function reachedLevel({ events }: Pick<ApplicationHistory, 'events'>): number {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const reached = level(events[index]!.toStage);
    if (reached !== null) return reached;
  }
  return 0;
}

/** Segunda-feira (UTC) da semana da data. */
export function weekStart(date: Date): string {
  const day = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

function daysToAdvance({ appliedAt, events }: ApplicationHistory): number | null {
  const advanced = events.find((event) => (level(event.toStage) ?? 0) >= ADVANCED);
  if (!appliedAt || !advanced) return null;
  return Math.max(0, Math.round((advanced.occurredAt.getTime() - appliedAt.getTime()) / DAY_MS));
}

export function summarizeApplications(
  applications: ApplicationHistory[],
  now = new Date(),
): Insights['applications'] {
  const reached = applications.map(reachedLevel);
  const sent = applications.filter((_, index) => reached[index]! >= SENT);
  const advanced = applications.filter((_, index) => reached[index]! >= ADVANCED);

  const weeks = Array.from({ length: WEEKS }, (_, index) =>
    weekStart(new Date(now.getTime() - (WEEKS - 1 - index) * 7 * DAY_MS)),
  );
  const sentWeeks = sent.flatMap((a) => (a.appliedAt ? [weekStart(a.appliedAt)] : []));

  return {
    total: applications.length,
    byStage: applicationStageSchema.options.map((stage) => ({
      stage,
      count: applications.filter((a) => a.stage === stage).length,
    })),
    funnel: STEPS.map((step, index) => ({
      step,
      count: reached.filter((value) => value >= index).length,
    })),
    weekly: weeks.map((week) => ({
      weekStart: week,
      count: sentWeeks.filter((sentWeek) => sentWeek === week).length,
    })),
    advanceRate: sent.length ? advanced.length / sent.length : null,
    medianDaysToAdvance: median(
      advanced.map(daysToAdvance).filter((days): days is number => days !== null),
    ),
    awaitingFollowUp: applications.filter((a) => followUpSuggestion(a, now)).length,
  };
}
