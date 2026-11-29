/**
 * As cores vivem em variáveis CSS (`index.css`), validadas sobre a superfície dos
 * cartões de cada tema. Uma série usa um só azul; o funil, que tem ordem, uma rampa.
 */
export const SERIES = 'var(--chart-series)';
export const FUNNEL_RAMP = [
  'var(--chart-ramp-1)',
  'var(--chart-ramp-2)',
  'var(--chart-ramp-3)',
  'var(--chart-ramp-4)',
] as const;
/** Trilho do medidor: um tom discreto do mesmo azul. */
export const TRACK = 'var(--chart-track)';

export const GRID = 'var(--chart-grid)';
export const AXIS = 'var(--chart-axis)';
/** O texto nunca usa a cor da série. */
export const INK = 'var(--ink)';
export const MUTED = 'var(--muted)';

export const tick = { fill: MUTED, fontSize: 12 } as const;

export const tooltipStyle = {
  contentStyle: {
    borderRadius: 10,
    border: `1px solid ${GRID}`,
    background: 'var(--surface)',
    fontSize: 12,
  },
  labelStyle: { color: INK, fontWeight: 600 },
  itemStyle: { color: INK },
  cursor: { fill: 'var(--surface-muted)', fillOpacity: 0.6 },
} as const;

export interface Datum {
  label: string;
  value: number;
  fill?: string;
}
