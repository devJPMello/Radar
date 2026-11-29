import { Clock, MapPin, Pencil, Trash2 } from 'lucide-react';
import { Link } from 'react-router';

import { STAGE_LABELS } from '../../lib/labels';
import { cx } from '../../ui/cx';
import { IconButton } from '../../ui/IconButton';
import type { Entry } from './calendar';
import { entryStyle, entryTitle, KIND_LABELS } from './kinds';
import { isHttpLink } from './links';

function timeLabel(entry: Entry): string {
  if (!entry.time) return 'Dia todo';
  const end = entry.type === 'event' ? entry.event.endTime : null;
  return end ? `${entry.time} às ${end}` : entry.time;
}

interface Props {
  entry: Entry;
  onEdit: () => void;
  onRemove: () => void;
}

/** Um compromisso por extenso. Próximos passos se editam na própria candidatura. */
export function EntryCard({ entry, onEdit, onRemove }: Props) {
  const event = entry.type === 'event' ? entry.event : null;
  const title = entryTitle(entry);

  return (
    <article className="space-y-1.5 rounded-xl border border-line p-3 text-sm">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1 space-y-1.5">
          <span
            className={cx(
              'inline-block rounded-lg px-2 py-0.5 text-xs font-medium',
              entryStyle(entry),
            )}
          >
            {event ? KIND_LABELS[event.kind] : 'Próximo passo'}
          </span>
          <h3 className="font-semibold break-words">{title}</h3>
        </div>
        {event && (
          <div className="flex">
            <IconButton label={`Editar ${title}`} onClick={onEdit}>
              <Pencil className="size-4" aria-hidden />
            </IconButton>
            <IconButton label={`Desmarcar ${title}`} onClick={onRemove}>
              <Trash2 className="size-4" aria-hidden />
            </IconButton>
          </div>
        )}
      </div>

      <p className="flex items-center gap-1.5 text-muted">
        <Clock className="size-4 shrink-0" aria-hidden />
        {timeLabel(entry)}
      </p>
      {event?.location && (
        <p className="flex items-start gap-1.5 text-muted">
          <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
          {isHttpLink(event.location) ? (
            <a
              href={event.location}
              target="_blank"
              rel="noopener noreferrer"
              className="min-w-0 break-all text-primary hover:underline"
            >
              {event.location}
            </a>
          ) : (
            <span className="min-w-0 break-words">{event.location}</span>
          )}
        </p>
      )}
      {event?.notes && <p className="break-words whitespace-pre-line">{event.notes}</p>}
      {event?.application && (
        <Link
          to={`/candidaturas/${event.application.id}`}
          className="inline-block text-primary hover:underline"
        >
          {[event.application.jobTitle, event.application.company].filter(Boolean).join(' · ')}
        </Link>
      )}
      {entry.type === 'step' && (
        <Link
          to={`/candidaturas/${entry.card.id}`}
          className="inline-block text-primary hover:underline"
        >
          Abrir candidatura ({STAGE_LABELS[entry.card.stage]})
        </Link>
      )}
    </article>
  );
}
