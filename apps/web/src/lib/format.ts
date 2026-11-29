import type { Salary } from '@radar/shared';

const PERIODS = { HOUR: '/hora', MONTH: '/mês', YEAR: '/ano' } as const;
const DAY_MS = 24 * 60 * 60 * 1000;

export function formatSalary(salary: Salary): string {
  const money = new Intl.NumberFormat('pt-BR', {
    ...(salary.currency ? { style: 'currency', currency: salary.currency } : {}),
    maximumFractionDigits: 0,
  });
  const { min, max } = salary;
  const range =
    min !== null && max !== null && min !== max
      ? `${money.format(min)} a ${money.format(max)}`
      : money.format(min ?? max ?? 0);

  return `${range}${salary.period ? PERIODS[salary.period] : ''}`;
}

const startOfDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/** "hoje", "ontem", "há 5 dias", "há 2 meses". */
export function formatAge(isoDate: string, now = new Date()): string {
  const days = Math.max(0, Math.round((startOfDay(now) - startOfDay(new Date(isoDate))) / DAY_MS));
  const relative = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' });
  if (days < 60) return relative.format(-days, 'day');
  return relative.format(-Math.floor(days / 30), 'month');
}

export function formatDate(isoDate: string): string {
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium' }).format(new Date(isoDate));
}

export function formatDateTime(isoDate: string): string {
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(
    new Date(isoDate),
  );
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Algo deu errado';
}
