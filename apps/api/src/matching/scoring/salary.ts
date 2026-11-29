import type { Salary } from '@radar/shared';

import type { ScoringConfig } from './scoring-config';

export interface MonthlyRange {
  low: number;
  high: number;
}

/**
 * Faixa mensal em reais. Nulo quando falta valor, moeda ou período, ou quando a
 * moeda não tem câmbio configurado: nesses casos nada é comparado.
 */
export function toMonthlyBrl(
  salary: Salary | null,
  config: ScoringConfig['salary'],
): MonthlyRange | null {
  const low = salary?.min ?? salary?.max ?? null;
  const high = salary?.max ?? salary?.min ?? null;
  if (!salary?.currency || !salary.period || low === null || high === null) return null;

  const rate = config.ratesToBrl[salary.currency];
  if (!rate) return null;

  const perMonth = { HOUR: config.hoursPerMonth, MONTH: 1, YEAR: 1 / 12 }[salary.period];
  return { low: low * perMonth * rate, high: high * perMonth * rate };
}
