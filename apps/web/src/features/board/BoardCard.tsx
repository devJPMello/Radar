import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { type ApplicationCard, applicationStageSchema } from '@radar/shared';
import { Link } from 'react-router';

import { STAGE_LABELS } from '../../lib/labels';
import { STAGES } from './board-moves';
import { CardSummary } from './CardSummary';

interface Props {
  card: ApplicationCard;
  onMove: (stage: ApplicationCard['stage']) => void;
}

export function BoardCard({ card, onMove }: Props) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: card.id });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`rounded-xl border border-line bg-surface p-3 shadow-card ${isDragging ? 'opacity-40' : ''}`}
    >
      <article className="space-y-2">
        <div className="flex items-start gap-2">
          {/* Só a alça arrasta: links e listas continuam clicáveis. */}
          <button
            ref={setActivatorNodeRef}
            type="button"
            className="cursor-grab touch-none rounded px-1 text-muted select-none hover:bg-surface-muted active:cursor-grabbing"
            aria-label={`Arrastar ${card.job.title}`}
            {...attributes}
            {...listeners}
          >
            ⠿
          </button>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold break-words">
              <Link to={`/candidaturas/${card.id}`} className="hover:text-primary hover:underline">
                {card.job.title}
              </Link>
            </h3>
            {card.job.company && <p className="text-xs text-muted">{card.job.company}</p>}
          </div>
        </div>
        <CardSummary card={card} />
        {/* Alternativa ao arrasto, prática no celular e com leitor de tela. */}
        <select
          aria-label={`Mover ${card.job.title} para`}
          className="w-full rounded-md border border-line bg-surface-muted px-2 py-1 text-xs text-muted"
          value={card.stage}
          onChange={(event) => onMove(applicationStageSchema.parse(event.target.value))}
        >
          {STAGES.map((stage) => (
            <option key={stage} value={stage}>
              {STAGE_LABELS[stage]}
            </option>
          ))}
        </select>
      </article>
    </li>
  );
}
