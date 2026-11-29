import type { AgendaEventKind } from '@radar/shared';

import type { Entry } from './calendar';

export const KIND_LABELS: Record<AgendaEventKind, string> = {
  MEETING: 'Reunião',
  INTERVIEW: 'Entrevista',
  TECHNICAL_TEST: 'Teste técnico',
  DEADLINE: 'Prazo',
  OTHER: 'Outro',
};

/** A cor reforça o tipo, que também aparece escrito. */
const KIND_STYLES: Record<AgendaEventKind, string> = {
  MEETING: 'bg-primary-soft text-primary-strong',
  INTERVIEW: 'bg-success-soft text-success',
  TECHNICAL_TEST: 'bg-warning-soft text-warning',
  DEADLINE: 'bg-danger-soft text-danger',
  OTHER: 'bg-surface-muted text-ink-soft',
};

/** O ponto do celular precisa da cor cheia. */
const KIND_DOTS: Record<AgendaEventKind, string> = {
  MEETING: 'bg-primary',
  INTERVIEW: 'bg-success',
  TECHNICAL_TEST: 'bg-warning',
  DEADLINE: 'bg-danger',
  OTHER: 'bg-muted',
};

/** Próximos passos vêm das candidaturas: contorno tracejado, sem preenchimento. */
const STEP_STYLE = 'border border-dashed border-primary text-primary-strong';

export const entryStyle = (entry: Entry): string =>
  entry.type === 'event' ? KIND_STYLES[entry.event.kind] : STEP_STYLE;

export const entryDot = (entry: Entry): string =>
  entry.type === 'event' ? KIND_DOTS[entry.event.kind] : 'border border-primary';

export const entryTitle = (entry: Entry): string =>
  entry.type === 'event' ? entry.event.title : entry.card.job.title;
