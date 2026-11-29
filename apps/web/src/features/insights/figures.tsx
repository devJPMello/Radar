import { SERIES, TRACK } from './chart-theme';

/** Um número em destaque, quando um gráfico não acrescentaria nada. */
export function StatTile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4 shadow-card">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-1 text-3xl font-semibold">{value}</dd>
      {note && <dd className="text-xs text-muted">{note}</dd>}
    </div>
  );
}

/** Uma proporção contra o próprio total. */
export function Meter({ label, part, whole }: { label: string; part: number; whole: number }) {
  const share = whole ? Math.round((part / whole) * 100) : 0;
  const text = `${part} de ${whole} (${share}%)`;

  return (
    <div className="grid grid-cols-1 gap-1 sm:grid-cols-[14rem_1fr_8rem] sm:items-center sm:gap-3">
      <span className="text-sm">{label}</span>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={whole}
        aria-valuenow={part}
        aria-valuetext={text}
        className="h-2 overflow-hidden rounded-full"
        style={{ backgroundColor: TRACK }}
      >
        <div
          className="h-full rounded-full"
          style={{ width: `${share}%`, backgroundColor: SERIES }}
        />
      </div>
      <span className="text-sm text-muted tabular-nums sm:text-right">{text}</span>
    </div>
  );
}
