import type { Announcements, ScreenReaderInstructions } from '@dnd-kit/core';
import type { ApplicationCard } from '@radar/shared';

import { STAGE_LABELS } from '../../lib/labels';
import { dropTarget } from './board-moves';

export const instructions: ScreenReaderInstructions = {
  draggable:
    'Para mover o cartão, pressione espaço. Use as setas para escolher o lugar, ' +
    'espaço para soltar e Esc para cancelar.',
};

/** O que o leitor de tela fala durante o arrasto. */
export function announcements(cards: ApplicationCard[]): Announcements {
  const title = (id: string | number) =>
    cards.find((card) => card.id === id)?.job.title ?? 'cartão';
  const place = (overId: string | number) => {
    const target = dropTarget(cards, String(overId));
    return target
      ? `${STAGE_LABELS[target.stage]}, posição ${target.position + 1}`
      : 'fora das colunas';
  };

  return {
    onDragStart: ({ active }) => `${title(active.id)} selecionado.`,
    onDragOver: ({ active, over }) =>
      over ? `${title(active.id)} sobre ${place(over.id)}.` : undefined,
    onDragEnd: ({ active, over }) =>
      over ? `${title(active.id)} solto em ${place(over.id)}.` : `${title(active.id)} solto.`,
    onDragCancel: ({ active }) => `Movimento de ${title(active.id)} cancelado.`,
  };
}
