import type { TailoringSummary } from '@radar/shared';

const missing = (status: TailoringSummary['afterStatus']) => {
  if (status === 'PENDING') return 'calculando…';
  if (status === 'FAILED') return 'a nova análise falhou';
  return 'ainda sem análise';
};

/** A nota antes e depois do ajuste. */
export function ScoreChange({ tailoring }: { tailoring: TailoringSummary }) {
  const { scoreBefore, scoreAfter, afterStatus } = tailoring;

  return (
    <p className="text-sm">
      Nota antes: <strong>{scoreBefore ?? 'sem análise'}</strong>
      <span aria-hidden> → </span>
      <span className="sr-only">. </span>
      Nota depois: <strong>{scoreAfter ?? missing(afterStatus)}</strong>
    </p>
  );
}
