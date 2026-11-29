import { type ReactNode, useId } from 'react';

import { Card } from '../../ui/feedback';
import type { Datum } from './chart-theme';

interface Props {
  title: string;
  description: string;
  /** Mesmos dados do gráfico, para quem prefere ou precisa de uma tabela. */
  table: { category: string; value: string; rows: Datum[] };
  children: ReactNode;
}

export function ChartCard({ title, description, table, children }: Props) {
  const headingId = useId();

  return (
    <Card className="space-y-3">
      <div>
        <h2 id={headingId} className="text-lg font-semibold">
          {title}
        </h2>
        <p className="text-sm text-muted">{description}</p>
      </div>
      <figure aria-labelledby={headingId}>{children}</figure>
      <details>
        <summary className="cursor-pointer text-sm text-primary">Ver tabela</summary>
        <table aria-labelledby={headingId} className="mt-2 w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-muted">
              <th scope="col" className="py-1 font-medium">
                {table.category}
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                {table.value}
              </th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {table.rows.map((row) => (
              <tr key={row.label} className="border-b border-line">
                <th scope="row" className="py-1 text-left font-normal">
                  {row.label}
                </th>
                <td className="py-1 text-right">{row.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </Card>
  );
}
