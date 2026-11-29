import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import type { ApplicationCard, ApplicationStage } from '@radar/shared';
import { useId } from 'react';

import { STAGE_LABELS } from '../../lib/labels';
import { BoardCard } from './BoardCard';
import { columnId } from './board-moves';

interface Props {
  stage: ApplicationStage;
  cards: ApplicationCard[];
  onMove: (id: string, stage: ApplicationStage) => void;
}

/** Só um reforço visual: o nome da etapa está sempre escrito ao lado. */
const STAGE_DOTS: Record<ApplicationStage, string> = {
  SAVED: 'bg-muted',
  APPLIED: 'bg-primary',
  INTERVIEW: 'bg-sky-500',
  TECHNICAL_TEST: 'bg-violet-500',
  OFFER: 'bg-success',
  CLOSED: 'bg-line-strong',
};

export function BoardColumn({ stage, cards, onMove }: Props) {
  const { setNodeRef, isOver } = useDroppable({ id: columnId(stage) });
  const headingId = useId();

  return (
    <section
      aria-labelledby={headingId}
      className="flex w-64 shrink-0 snap-start flex-col rounded-2xl bg-surface-muted p-2 xl:w-auto xl:min-w-56 xl:flex-1"
    >
      <h2 id={headingId} className="flex items-center gap-2 px-1.5 py-1.5 text-sm font-semibold">
        <span aria-hidden className={`size-2.5 rounded-full ${STAGE_DOTS[stage]}`} />
        {STAGE_LABELS[stage]}
        <span className="ml-auto rounded-full bg-surface px-2 text-xs text-muted">
          {cards.length}
        </span>
      </h2>
      <SortableContext items={cards.map((card) => card.id)} strategy={verticalListSortingStrategy}>
        <ul
          ref={setNodeRef}
          className={`flex min-h-32 flex-1 flex-col gap-2 rounded-lg p-1 ${isOver ? 'bg-primary-soft' : ''}`}
        >
          {cards.map((card) => (
            <BoardCard key={card.id} card={card} onMove={(target) => onMove(card.id, target)} />
          ))}
        </ul>
      </SortableContext>
    </section>
  );
}
