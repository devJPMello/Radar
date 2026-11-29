import { describe, expect, it } from 'vitest';

import { agendaEvent, card } from '../../test/fixtures';
import { addDays, addMonths, entriesByDay, isDay, monthWeeks, toDay } from './calendar';

describe('datas do calendário', () => {
  it('atravessa meses e anos', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('não estoura o fim de um mês curto', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonths('2026-01-15', -1)).toBe('2025-12-15');
  });

  it('cobre o mês em semanas inteiras, de domingo a sábado', () => {
    const weeks = monthWeeks('2026-11-17');

    expect(weeks).toHaveLength(5);
    expect(weeks[0]![0]).toBe('2026-11-01');
    expect(weeks.at(-1)![6]).toBe('2026-12-05');
    // Fevereiro que começa no domingo cabe em quatro semanas.
    expect(monthWeeks('2026-02-10')).toHaveLength(4);
    expect(monthWeeks('2026-08-10')).toHaveLength(6);
  });

  it('só aceita dias que existem', () => {
    expect(isDay('2026-11-29')).toBe(true);
    for (const value of [null, '', 'amanhã', '2026-02-30', '2026-13-01']) {
      expect(isDay(value)).toBe(false);
    }
  });
});

describe('o que há em cada dia', () => {
  it('junta compromissos e próximos passos, com o dia todo primeiro', () => {
    const stepAt = new Date(2026, 11, 2, 9, 30);
    const days = entriesByDay(
      [
        agendaEvent({ id: 'tarde', startTime: '14:00' }),
        agendaEvent({ id: 'dia-todo', startTime: null, endTime: null }),
      ],
      [card({ stage: 'INTERVIEW', nextStepAt: stepAt.toISOString() })],
    );

    expect(days.get(toDay(stepAt))?.map((entry) => [entry.type, entry.time])).toEqual([
      ['event', null],
      ['step', '09:30'],
      ['event', '14:00'],
    ]);
  });

  it('ignora o próximo passo de uma candidatura encerrada', () => {
    const days = entriesByDay(
      [],
      [card({ stage: 'CLOSED', nextStepAt: '2026-12-02T12:00:00.000Z' })],
    );

    expect(days.size).toBe(0);
  });
});
