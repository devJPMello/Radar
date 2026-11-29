import type { AgendaEvent, ApplicationCard } from '@radar/shared';

/*
 * Os dias circulam como "AAAA-MM-DD". As contas usam o meio-dia local, para uma
 * mudança de horário de verão não empurrar a data.
 */
const pad = (value: number) => String(value).padStart(2, '0');

export const toDay = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export const fromDay = (day: string): Date => new Date(`${day}T12:00:00`);

export const isDay = (value: string | null): value is string =>
  value !== null && /^\d{4}-\d{2}-\d{2}$/.test(value) && toDay(fromDay(value)) === value;

export function addDays(day: string, amount: number): string {
  const date = fromDay(day);
  date.setDate(date.getDate() + amount);
  return toDay(date);
}

/** O mesmo dia em outro mês; dia 31 em um mês curto vira o último dele. */
export function addMonths(day: string, amount: number): string {
  const date = fromDay(day);
  const target = new Date(date.getFullYear(), date.getMonth() + amount, 1, 12);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(date.getDate(), last));
  return toDay(target);
}

/** As semanas inteiras, de domingo a sábado, que cobrem o mês do dia. */
export function monthWeeks(day: string): string[][] {
  const month = day.slice(0, 7);
  const first = `${month}-01`;
  let cursor = addDays(first, -fromDay(first).getDay());
  const weeks: string[][] = [];

  do {
    weeks.push(Array.from({ length: 7 }, (_, index) => addDays(cursor, index)));
    cursor = addDays(cursor, 7);
  } while (cursor.slice(0, 7) === month);

  return weeks;
}

const format = (options: Intl.DateTimeFormatOptions) => {
  const formatter = new Intl.DateTimeFormat('pt-BR', options);
  return (day: string) => formatter.format(fromDay(day));
};

export const monthTitle = format({ month: 'long', year: 'numeric' });
export const longDay = format({ weekday: 'long', day: 'numeric', month: 'long' });
export const shortDay = format({ weekday: 'short', day: '2-digit', month: '2-digit' });
export const fullDate = format({ day: 'numeric', month: 'long', year: 'numeric' });

/** Algo marcado em um dia: um compromisso ou o próximo passo de uma candidatura. */
export type Entry =
  | { type: 'event'; key: string; day: string; time: string | null; event: AgendaEvent }
  | { type: 'step'; key: string; day: string; time: string; card: ApplicationCard };

/**
 * Junta compromissos e próximos passos, agrupados por dia: o que é do dia todo
 * primeiro, depois pela hora.
 */
export function entriesByDay(
  events: AgendaEvent[],
  cards: ApplicationCard[],
): Map<string, Entry[]> {
  const entries: Entry[] = events.map((event) => ({
    type: 'event',
    key: event.id,
    day: event.date,
    time: event.startTime,
    event,
  }));

  for (const card of cards) {
    // Candidatura encerrada não tem mais próximo passo.
    if (!card.nextStepAt || card.stage === 'CLOSED') continue;
    const at = new Date(card.nextStepAt);
    entries.push({
      type: 'step',
      key: `step-${card.id}`,
      day: toDay(at),
      time: `${pad(at.getHours())}:${pad(at.getMinutes())}`,
      card,
    });
  }

  entries.sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''));
  const days = new Map<string, Entry[]>();
  for (const entry of entries) {
    days.set(entry.day, [...(days.get(entry.day) ?? []), entry]);
  }
  return days;
}
