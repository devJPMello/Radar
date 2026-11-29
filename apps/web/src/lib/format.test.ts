import { describe, expect, it } from 'vitest';

import { formatAge, formatSalary } from './format';

describe('formatAge', () => {
  const now = new Date(2026, 10, 29, 0, 30);

  it.each([
    [new Date(2026, 10, 29, 0, 5), 'hoje'],
    // Menos de 24 horas atrás, mas no dia anterior.
    [new Date(2026, 10, 28, 22, 0), 'ontem'],
    [new Date(2026, 10, 19, 12, 0), 'há 10 dias'],
    [new Date(2026, 7, 1, 12, 0), 'há 4 meses'],
    // Relógios fora de sincronia não geram datas no futuro.
    [new Date(2026, 11, 1), 'hoje'],
  ])('%s é "%s"', (date, expected) => {
    expect(formatAge(date.toISOString(), now)).toBe(expected);
  });
});

describe('formatSalary', () => {
  const format = (salary: Parameters<typeof formatSalary>[0]) =>
    formatSalary(salary).replace(/\s/g, ' ');

  it.each([
    [{ min: 4000, max: 5000, currency: 'BRL', period: 'MONTH' }, 'R$ 4.000 a R$ 5.000/mês'],
    [{ min: null, max: 60000, currency: 'USD', period: 'YEAR' }, 'US$ 60.000/ano'],
    [{ min: 80, max: 80, currency: 'BRL', period: 'HOUR' }, 'R$ 80/hora'],
    [{ min: 3000, max: null, currency: null, period: null }, '3.000'],
  ] as const)('formata %o', (salary, expected) => {
    expect(format(salary)).toBe(expected);
  });
});
