import { ChevronLeft, ChevronRight } from 'lucide-react';
import { type KeyboardEvent, useEffect, useId, useRef } from 'react';

import { Button } from '../../ui/Button';
import { cx } from '../../ui/cx';
import { IconButton } from '../../ui/IconButton';
import {
  addDays,
  addMonths,
  type Entry,
  fromDay,
  fullDate,
  monthTitle,
  monthWeeks,
} from './calendar';
import { entryDot, entryStyle, entryTitle } from './kinds';

const WEEKDAYS = [
  ['Dom', 'Domingo'],
  ['Seg', 'Segunda'],
  ['Ter', 'Terça'],
  ['Qua', 'Quarta'],
  ['Qui', 'Quinta'],
  ['Sex', 'Sexta'],
  ['Sáb', 'Sábado'],
] as const;

/** Quantos compromissos cabem escritos em um dia; o resto vira "+N". */
const VISIBLE = 2;

/** Teclas de um calendário: setas, início e fim da semana, e troca de mês. */
const MOVES: Record<string, (day: string) => string> = {
  ArrowLeft: (day) => addDays(day, -1),
  ArrowRight: (day) => addDays(day, 1),
  ArrowUp: (day) => addDays(day, -7),
  ArrowDown: (day) => addDays(day, 7),
  Home: (day) => addDays(day, -fromDay(day).getDay()),
  End: (day) => addDays(day, 6 - fromDay(day).getDay()),
  PageUp: (day) => addMonths(day, -1),
  PageDown: (day) => addMonths(day, 1),
};

interface Props {
  selected: string;
  today: string;
  entries: Map<string, Entry[]>;
  onSelect: (day: string) => void;
}

export function MonthCalendar({ selected, today, entries, onSelect }: Props) {
  const titleId = useId();
  const table = useRef<HTMLTableElement>(null);
  /** Só o teclado leva o foco junto com a seleção. */
  const followFocus = useRef(false);
  const month = selected.slice(0, 7);

  useEffect(() => {
    if (!followFocus.current) return;
    followFocus.current = false;
    table.current?.querySelector<HTMLButtonElement>(`[data-day="${selected}"]`)?.focus();
  }, [selected]);

  const handleKey = (event: KeyboardEvent) => {
    const move = MOVES[event.key];
    if (!move) return;
    event.preventDefault();
    followFocus.current = true;
    onSelect(move(selected));
  };

  return (
    <section className="rounded-2xl border border-line bg-surface p-2 shadow-card sm:p-4">
      <div className="mb-3 flex items-center gap-1">
        <h2 id={titleId} aria-live="polite" className="mr-auto px-1 text-lg font-semibold">
          <span className="inline-block first-letter:uppercase">{monthTitle(selected)}</span>
        </h2>
        <Button variant="secondary" onClick={() => onSelect(today)}>
          Hoje
        </Button>
        <IconButton label="Mês anterior" onClick={() => onSelect(addMonths(selected, -1))}>
          <ChevronLeft className="size-5" aria-hidden />
        </IconButton>
        <IconButton label="Próximo mês" onClick={() => onSelect(addMonths(selected, 1))}>
          <ChevronRight className="size-5" aria-hidden />
        </IconButton>
      </div>

      <table
        ref={table}
        role="grid"
        aria-labelledby={titleId}
        className="w-full table-fixed border-separate border-spacing-1"
      >
        <thead>
          <tr>
            {WEEKDAYS.map(([short, long]) => (
              <th key={short} scope="col" className="pb-1 text-xs font-semibold text-muted">
                <abbr title={long} className="no-underline">
                  {short}
                </abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody onKeyDown={handleKey}>
          {monthWeeks(selected).map((week) => (
            <tr key={week[0]}>
              {week.map((day) => {
                const items = entries.get(day) ?? [];
                const count = items.length === 1 ? '1 compromisso' : `${items.length} compromissos`;
                const outside = !day.startsWith(month);
                return (
                  <td key={day} className="p-0 align-top">
                    <button
                      type="button"
                      data-day={day}
                      tabIndex={day === selected ? 0 : -1}
                      aria-pressed={day === selected}
                      aria-current={day === today ? 'date' : undefined}
                      aria-label={items.length ? `${fullDate(day)}, ${count}` : fullDate(day)}
                      onClick={() => onSelect(day)}
                      className={cx(
                        'flex h-14 w-full cursor-pointer flex-col items-center gap-1 rounded-xl border p-1',
                        'transition-colors sm:h-24 sm:items-stretch sm:p-1.5',
                        day === selected
                          ? 'border-primary bg-primary-soft/50'
                          : 'border-line hover:border-line-strong hover:bg-surface-muted',
                        outside && 'opacity-60',
                      )}
                    >
                      <span
                        className={cx(
                          'flex size-6 items-center justify-center self-center rounded-full text-sm tabular-nums sm:self-start',
                          day === today && 'bg-primary font-bold text-on-primary',
                        )}
                      >
                        {fromDay(day).getDate()}
                      </span>
                      {/* No celular, pontos; com espaço, os nomes. */}
                      {items.length > 0 && (
                        <span aria-hidden className="flex gap-0.5 sm:hidden">
                          {items.slice(0, 3).map((entry) => (
                            <span
                              key={entry.key}
                              className={cx('size-2 rounded-full', entryDot(entry))}
                            />
                          ))}
                        </span>
                      )}
                      <span aria-hidden className="hidden min-w-0 flex-col gap-0.5 sm:flex">
                        {items.slice(0, VISIBLE).map((entry) => (
                          <span
                            key={entry.key}
                            className={cx(
                              'truncate rounded-md px-1 text-left text-[11px] leading-4 font-medium',
                              entryStyle(entry),
                            )}
                          >
                            {entryTitle(entry)}
                          </span>
                        ))}
                        {items.length > VISIBLE && (
                          <span className="px-1 text-left text-[11px] leading-3 text-muted">
                            +{items.length - VISIBLE}
                          </span>
                        )}
                      </span>
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
