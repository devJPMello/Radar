import type { JobAlert, JobAnalysis } from '@radar/shared';

import type { ScoringConfig } from './scoring-config';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface AlertInput {
  publishedAt: Date;
  /** Nulo enquanto a vaga não foi analisada: então só a idade é conhecida. */
  analysis: Pick<JobAnalysis, 'titleLevel' | 'minYearsExperience' | 'salary'> | null;
}

/**
 * Alertas dependem só da vaga e são calculados na leitura, porque "vaga antiga"
 * muda com o passar dos dias.
 */
export function computeAlerts(
  { publishedAt, analysis }: AlertInput,
  config: ScoringConfig['alerts'],
  now = new Date(),
): JobAlert[] {
  const alerts: JobAlert[] = [];

  if (
    analysis?.titleLevel === 'JUNIOR' &&
    (analysis.minYearsExperience ?? 0) >= config.juniorTitleMinYears
  ) {
    alerts.push('JUNIOR_ONLY_IN_TITLE');
  }
  if (analysis && analysis.salary?.min == null && analysis.salary?.max == null) {
    alerts.push('SALARY_NOT_INFORMED');
  }
  if (now.getTime() - publishedAt.getTime() > config.oldPostingDays * DAY_MS) {
    alerts.push('OLD_POSTING');
  }
  return alerts;
}
