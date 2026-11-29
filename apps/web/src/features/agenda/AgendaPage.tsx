import type { AgendaEvent } from '@radar/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';

import { agendaApi, applicationsApi } from '../../lib/api/endpoints';
import { errorMessage } from '../../lib/format';
import { queryKeys } from '../../lib/query';
import { Button } from '../../ui/Button';
import { Card, ErrorNotice, Spinner } from '../../ui/feedback';
import { PageHeader } from '../../ui/PageHeader';
import { useToast } from '../../ui/toast-context';
import {
  addDays,
  entriesByDay,
  type Entry,
  isDay,
  longDay,
  monthWeeks,
  shortDay,
  toDay,
} from './calendar';
import { EntryCard } from './EntryCard';
import { EventForm } from './EventForm';
import { entryTitle } from './kinds';
import { MonthCalendar } from './MonthCalendar';
import { useAgenda } from './useAgenda';

const UPCOMING_DAYS = 30;
const UPCOMING_LIMIT = 6;

/** `'new'` abre o formulário vazio; um compromisso abre a edição dele. */
type Editing = 'new' | AgendaEvent | null;

function Upcoming({
  days,
  onSelect,
}: {
  days: [string, Entry[]][];
  onSelect: (day: string) => void;
}) {
  const items = days.flatMap(([, entries]) => entries).slice(0, UPCOMING_LIMIT);

  return (
    <Card className="space-y-3">
      <h2 className="font-semibold">Próximos {UPCOMING_DAYS} dias</h2>
      {items.length ? (
        <ul className="space-y-1">
          {items.map((entry) => (
            <li key={entry.key}>
              <button
                type="button"
                className="flex w-full cursor-pointer gap-3 rounded-lg p-1.5 text-left text-sm hover:bg-surface-muted"
                onClick={() => onSelect(entry.day)}
              >
                <span className="w-20 shrink-0 text-muted first-letter:uppercase">
                  {shortDay(entry.day)}
                </span>
                <span className="min-w-0 flex-1 truncate font-medium">{entryTitle(entry)}</span>
                <span className="shrink-0 text-muted tabular-nums">{entry.time}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">Nada marcado por enquanto.</p>
      )}
    </Card>
  );
}

export function AgendaPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const today = toDay(new Date());
  const requested = params.get('dia');
  const selected = isDay(requested) ? requested : today;
  // Quem chega pela candidatura já encontra o formulário aberto.
  const [editing, setEditing] = useState<Editing>(params.has('novo') ? 'new' : null);
  const fromApplication = params.get('candidatura') ?? undefined;

  const weeks = monthWeeks(selected);
  const month = useAgenda(weeks[0]![0]!, weeks.at(-1)![6]!);
  const soon = useAgenda(today, addDays(today, UPCOMING_DAYS));
  const board = useQuery({ queryKey: queryKeys.applications, queryFn: applicationsApi.board });
  const cards = board.data?.items ?? [];

  const entries = entriesByDay(month.data?.items ?? [], cards);
  const upcoming = [...entriesByDay(soon.data?.items ?? [], cards)]
    .filter(([day]) => day >= today && day <= addDays(today, UPCOMING_DAYS))
    .sort(([a], [b]) => a.localeCompare(b));
  const ofDay = entries.get(selected) ?? [];

  const select = (day: string) => {
    setParams({ dia: day }, { replace: true });
    // Mudar de dia abandona uma edição, mas leva junto um compromisso novo.
    if (editing !== 'new') setEditing(null);
  };
  const close = (day = selected) => {
    setEditing(null);
    setParams({ dia: day }, { replace: true });
  };

  const remove = useMutation({
    mutationFn: (id: string) => agendaApi.remove(id),
    onSuccess: () => toast({ message: 'Compromisso desmarcado.' }),
    onError: (error) => toast({ message: errorMessage(error) }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.agenda }),
  });
  const confirmRemoval = (event: AgendaEvent) => {
    if (window.confirm(`Desmarcar "${event.title}"?`)) remove.mutate(event.id);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Agenda"
        description="Reuniões, entrevistas e prazos, junto dos próximos passos das candidaturas."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus className="size-4.5" aria-hidden />
            Novo compromisso
          </Button>
        }
      />
      {month.isError && <ErrorNotice error={month.error} onRetry={() => void month.refetch()} />}

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <MonthCalendar selected={selected} today={today} entries={entries} onSelect={select} />

        <div className="space-y-4">
          {editing ? (
            // A chave recomeça o formulário ao trocar de compromisso ou de dia.
            <EventForm
              key={editing === 'new' ? `new-${selected}` : editing.id}
              event={editing === 'new' ? undefined : editing}
              day={selected}
              applicationId={fromApplication}
              applications={cards}
              onSaved={close}
              onCancel={() => close()}
            />
          ) : (
            <Card className="space-y-3">
              <h2 className="font-semibold first-letter:uppercase">{longDay(selected)}</h2>
              {month.isPending && <Spinner />}
              {ofDay.map((entry) => (
                <EntryCard
                  key={entry.key}
                  entry={entry}
                  onEdit={() => entry.type === 'event' && setEditing(entry.event)}
                  onRemove={() => entry.type === 'event' && confirmRemoval(entry.event)}
                />
              ))}
              {!month.isPending && !ofDay.length && (
                <p className="text-sm text-muted">Nenhum compromisso neste dia.</p>
              )}
              <Button variant="secondary" className="w-full" onClick={() => setEditing('new')}>
                Marcar neste dia
              </Button>
            </Card>
          )}
          <Upcoming days={upcoming} onSelect={select} />
        </div>
      </div>
    </div>
  );
}
