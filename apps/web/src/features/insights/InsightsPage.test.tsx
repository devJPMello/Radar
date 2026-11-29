import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { insights } from '../../test/fixtures';
import { renderApp } from '../../test/render';

const rowsOf = (name: string) =>
  within(screen.getByRole('table', { name, hidden: true }))
    .getAllByRole('row', { hidden: true })
    .slice(1)
    .map((row) => row.textContent);

describe('painel', () => {
  it('mostra os números principais e os medidores', async () => {
    renderApp('/painel', { 'GET /insights': insights() });

    expect(await screen.findByText('33%')).toBeVisible();
    expect(screen.getByText('Candidaturas enviadas').nextSibling).toHaveTextContent('3');
    expect(screen.getByRole('meter', { name: 'Júnior só no título' })).toHaveAttribute(
      'aria-valuetext',
      '2 de 8 (25%)',
    );
  });

  it('oferece os dados de cada gráfico em tabela', async () => {
    renderApp('/painel', { 'GET /insights': insights() });
    await screen.findByText('33%');

    expect(rowsOf('Funil das candidaturas')).toEqual([
      'No quadro4',
      'Enviadas3',
      'Entrevista ou teste1',
      'Proposta0',
    ]);
    expect(rowsOf('Envios por semana')).toEqual(['16/111', '23/112']);
    expect(rowsOf('O que mais falta')).toEqual(['Docker4', 'AWS2']);
  });

  it('não inventa números quando não há dados', async () => {
    const empty = insights();
    renderApp('/painel', {
      'GET /insights': insights({
        applications: { ...empty.applications, total: 0 },
        market: { ...empty.market, analyzedJobs: 0 },
      }),
    });

    expect(await screen.findByText('Ainda não há candidaturas')).toBeVisible();
    expect(screen.getByText('Nenhuma vaga analisada ainda')).toBeVisible();
    expect(screen.queryByRole('table', { hidden: true })).not.toBeInTheDocument();
  });
});
