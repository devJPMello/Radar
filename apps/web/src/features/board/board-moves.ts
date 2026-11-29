import { type ApplicationCard, type ApplicationStage, applicationStageSchema } from '@radar/shared';

export const STAGES = applicationStageSchema.options;

const COLUMN_PREFIX = 'column:';
export const columnId = (stage: ApplicationStage) => `${COLUMN_PREFIX}${stage}`;

export function column(cards: ApplicationCard[], stage: ApplicationStage): ApplicationCard[] {
  return cards.filter((card) => card.stage === stage).sort((a, b) => a.position - b.position);
}

export interface Target {
  stage: ApplicationStage;
  position: number;
}

/**
 * Onde o cartão seria solto: sobre outro cartão, toma o lugar dele; sobre uma
 * coluna, vai para o fim.
 */
export function dropTarget(cards: ApplicationCard[], overId: string): Target | null {
  if (overId.startsWith(COLUMN_PREFIX)) {
    const stage = applicationStageSchema.safeParse(overId.slice(COLUMN_PREFIX.length)).data;
    return stage ? { stage, position: column(cards, stage).length } : null;
  }
  const over = cards.find((card) => card.id === overId);
  if (!over) return null;
  return {
    stage: over.stage,
    position: column(cards, over.stage).findIndex((card) => card.id === overId),
  };
}

/** O mesmo movimento que a API fará, para a tela responder na hora. */
export function moveCard(
  cards: ApplicationCard[],
  id: string,
  { stage, position }: Target,
): ApplicationCard[] {
  const moving = cards.find((card) => card.id === id);
  if (!moving) return cards;

  const target = column(cards, stage).filter((card) => card.id !== id);
  const index = Math.min(Math.max(position, 0), target.length);
  target.splice(index, 0, { ...moving, stage });

  const renumbered = new Map(target.map((card, i) => [card.id, { ...card, position: i }]));
  if (moving.stage !== stage) {
    column(cards, moving.stage)
      .filter((card) => card.id !== id)
      .forEach((card, i) => renumbered.set(card.id, { ...card, position: i }));
  }
  return cards.map((card) => renumbered.get(card.id) ?? card);
}
