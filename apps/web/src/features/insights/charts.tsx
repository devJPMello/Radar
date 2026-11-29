import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { AXIS, type Datum, GRID, INK, SERIES, tick, tooltipStyle } from './chart-theme';

const BAR_THICKNESS = 20;
const ROW_HEIGHT = 36;
const COLUMNS_HEIGHT = 220;

/** Barras horizontais com o valor na ponta; a categoria fica no eixo. */
export function HorizontalBars({ data, unit }: { data: Datum[]; unit: string }) {
  const height = data.length * ROW_HEIGHT;

  return (
    <ResponsiveContainer width="100%" height={height} initialDimension={{ width: 600, height }}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 40, bottom: 0, left: 0 }}>
        <XAxis type="number" hide />
        <YAxis
          type="category"
          dataKey="label"
          width={140}
          tick={tick}
          tickLine={false}
          axisLine={{ stroke: AXIS }}
        />
        <Tooltip {...tooltipStyle} formatter={(value) => [value, unit]} />
        <Bar dataKey="value" fill={SERIES} barSize={BAR_THICKNESS} radius={[0, 4, 4, 0]}>
          <LabelList dataKey="value" position="right" fill={INK} fontSize={12} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Colunas ao longo do tempo; os valores vêm do eixo e da dica ao passar. */
export function Columns({ data, unit }: { data: Datum[]; unit: string }) {
  return (
    <ResponsiveContainer
      width="100%"
      height={COLUMNS_HEIGHT}
      initialDimension={{ width: 600, height: COLUMNS_HEIGHT }}
    >
      <BarChart data={data} margin={{ top: 8, right: 0, bottom: 0, left: -24 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="label" tick={tick} tickLine={false} axisLine={{ stroke: AXIS }} />
        <YAxis allowDecimals={false} tick={tick} tickLine={false} axisLine={false} />
        <Tooltip
          {...tooltipStyle}
          formatter={(value) => [value, unit]}
          labelFormatter={(label) => <>Semana de {label}</>}
        />
        <Bar dataKey="value" fill={SERIES} maxBarSize={24} radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
