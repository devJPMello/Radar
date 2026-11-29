import { type ApplicationStage, FOLLOW_UP_AFTER_DAYS } from '@radar/shared';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Etapas que só existem depois de a candidatura ter sido enviada. */
const SENT_STAGES: ApplicationStage[] = ['APPLIED', 'INTERVIEW', 'TECHNICAL_TEST', 'OFFER'];

export interface FollowUpInput {
  stage: ApplicationStage;
  stageChangedAt: Date;
  followedUpAt: Date | null;
}

/** Sugere um follow-up para a candidatura parada em "aplicada". */
export function followUpSuggestion(
  { stage, stageChangedAt, followedUpAt }: FollowUpInput,
  now = new Date(),
): { daysWaiting: number } | null {
  if (stage !== 'APPLIED') return null;
  // Um follow-up feito reinicia a contagem.
  const since = Math.max(stageChangedAt.getTime(), followedUpAt?.getTime() ?? 0);
  const daysWaiting = Math.floor((now.getTime() - since) / DAY_MS);
  return daysWaiting >= FOLLOW_UP_AFTER_DAYS ? { daysWaiting } : null;
}

/** O que muda na candidatura quando ela troca de etapa. */
export function stageChange(
  current: { appliedAt: Date | null },
  target: ApplicationStage,
  now = new Date(),
) {
  // Voltar para "salva" desfaz o envio; encerrar mantém o que houve.
  const appliedAt =
    target === 'SAVED' ? null : (current.appliedAt ?? (SENT_STAGES.includes(target) ? now : null));

  return {
    stage: target,
    stageChangedAt: now,
    appliedAt,
    followedUpAt: null,
    ...(target === 'CLOSED' ? {} : { closedReason: null }),
  };
}

/** Coloca um cartão na posição pedida de uma coluna. */
export function insertAt(column: string[], id: string, position: number): string[] {
  const others = column.filter((item) => item !== id);
  const index = Math.min(Math.max(position, 0), others.length);
  return [...others.slice(0, index), id, ...others.slice(index)];
}
