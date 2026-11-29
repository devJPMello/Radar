function tone(score: number): { ring: string; text: string } {
  if (score >= 75) return { ring: 'var(--success)', text: 'text-success' };
  if (score >= 50) return { ring: 'var(--primary)', text: 'text-primary-strong' };
  return { ring: 'var(--muted)', text: 'text-muted' };
}

/** A nota dentro de um anel preenchido na mesma proporção. */
export function ScoreBadge({ score }: { score: number }) {
  const { ring, text } = tone(score);

  return (
    <div
      role="img"
      aria-label={`Compatibilidade ${score} de 100`}
      className="flex size-14 shrink-0 items-center justify-center rounded-full p-1"
      style={{ background: `conic-gradient(${ring} ${score}%, var(--surface-muted) 0)` }}
    >
      <span
        className={`flex size-full items-center justify-center rounded-full bg-surface text-lg font-bold tabular-nums ${text}`}
      >
        {score}
      </span>
    </div>
  );
}
