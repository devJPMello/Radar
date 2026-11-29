import {
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { type ApplicationCard, FOLLOW_UP_AFTER_DAYS } from '@radar/shared';
import { useState } from 'react';
import { Link } from 'react-router';

import { EmptyState, ErrorNotice, Spinner } from '../../ui/feedback';
import { PageHeader } from '../../ui/PageHeader';
import { announcements, instructions } from './announcements';
import { column, dropTarget, moveCard, STAGES } from './board-moves';
import { BoardColumn } from './BoardColumn';
import { CardSummary } from './CardSummary';
import { boardCollision } from './collision';
import { useBoard } from './useBoard';

function FollowUps({ cards }: { cards: ApplicationCard[] }) {
  const waiting = cards.filter((card) => card.followUp);
  if (!waiting.length) return null;

  return (
    <aside className="rounded-xl border border-warning/40 bg-warning-soft p-4 text-sm text-warning">
      <h2 className="font-semibold">Vale um follow-up</h2>
      <p>Sem retorno há {FOLLOW_UP_AFTER_DAYS} dias ou mais:</p>
      <ul className="mt-1 list-inside list-disc">
        {waiting.map((card) => (
          <li key={card.id}>
            <Link to={`/candidaturas/${card.id}`} className="font-medium underline">
              {[card.job.title, card.job.company].filter(Boolean).join(' · ')}
            </Link>
          </li>
        ))}
      </ul>
    </aside>
  );
}

export function BoardPage() {
  const { board, move } = useBoard();
  const [activeId, setActiveId] = useState<string>();
  /** Posição provisória enquanto o cartão passa por outra coluna. */
  const [preview, setPreview] = useState<ApplicationCard[]>();
  const sensors = useSensors(
    // A distância mínima deixa um clique continuar sendo um clique.
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  if (board.isPending) return <Spinner />;
  if (board.isError) {
    return <ErrorNotice error={board.error} onRetry={() => void board.refetch()} />;
  }

  const saved = board.data.items;
  const cards = preview ?? saved;
  const active = cards.find((card) => card.id === activeId);

  const reset = () => {
    setActiveId(undefined);
    setPreview(undefined);
  };

  const dragOver = ({ active: dragged, over }: DragOverEvent) => {
    const target = over && dropTarget(cards, String(over.id));
    const card = cards.find((item) => item.id === dragged.id);
    if (target && card && card.stage !== target.stage) {
      setPreview(moveCard(cards, card.id, target));
    }
  };

  const dragEnd = ({ active: dragged, over }: DragEndEvent) => {
    const id = String(dragged.id);
    const target = over && dropTarget(cards, String(over.id));
    const before = saved.find((item) => item.id === id);
    reset();
    if (!target || !before) return;
    if (before.stage !== target.stage || before.position !== target.position) move(id, target);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Candidaturas"
        description="Arraste os cartões entre as etapas. Abra um cartão para anotar contato, datas e currículo."
      />

      <FollowUps cards={saved} />
      {saved.length === 0 && (
        <EmptyState title="Seu quadro está vazio">
          Salve uma vaga no{' '}
          <Link to="/" className="text-primary hover:underline">
            feed
          </Link>{' '}
          para acompanhá-la aqui.
        </EmptyState>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={boardCollision}
        accessibility={{
          announcements: announcements(cards),
          screenReaderInstructions: instructions,
        }}
        onDragStart={({ active: dragged }) => setActiveId(String(dragged.id))}
        onDragOver={dragOver}
        onDragEnd={dragEnd}
        onDragCancel={reset}
      >
        <div className="flex snap-x items-stretch gap-3 overflow-x-auto pb-3">
          {STAGES.map((stage) => (
            <BoardColumn
              key={stage}
              stage={stage}
              cards={column(cards, stage)}
              onMove={(id, target) =>
                move(id, { stage: target, position: column(saved, target).length })
              }
            />
          ))}
        </div>
        <DragOverlay>
          {active && (
            <div className="space-y-2 rounded-xl border border-primary bg-surface p-3 shadow-lg">
              <p className="text-sm font-semibold">{active.job.title}</p>
              <CardSummary card={active} />
            </div>
          )}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
