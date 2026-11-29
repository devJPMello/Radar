import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { reply } from '../../test/fake-api';
import { feed, job, match, profile } from '../../test/fixtures';
import { renderApp } from '../../test/render';

const first = job({ alerts: ['JUNIOR_ONLY_IN_TITLE', 'OLD_POSTING'] });
const second = job({
  id: '01920000-0000-7000-8000-0000000000a2',
  title: 'Programador Júnior',
  match: { ...match, score: 61 },
});
const JOB_PATH = `/jobs/${first.id}`;

describe('feed', () => {
  it('mostra os cartões na ordem recebida, com score, selos, alertas e fonte', async () => {
    renderApp('/', { 'GET /feed': feed([first, second], { pendingAnalysis: 3 }) });

    const cards = await screen.findAllByRole('article');
    expect(cards.map((card) => within(card).getByRole('heading').textContent)).toEqual([
      first.title,
      second.title,
    ]);
    const card = within(cards[0]!);
    expect(card.getByRole('img', { name: 'Compatibilidade 88 de 100' })).toBeVisible();
    expect(card.getByText(/Júnior só no título/)).toBeVisible();
    expect(card.getByText(/Vaga antiga/)).toBeVisible();
    expect(card.getByText(/R\$\s4\.000 a R\$\s5\.000\/mês/)).toBeVisible();
    expect(card.getByText(/Remotive/)).toBeVisible();
    expect(card.getByText(/há 2 dias|anteontem/)).toBeVisible();
    expect(card.getByText('Kubernetes', { exact: false })).toBeVisible();
    expect(screen.getByRole('link', { name: '3 aguardando análise' })).toBeVisible();
  });

  it('aplica filtros pela URL e permite limpar', async () => {
    const { user, api } = renderApp('/?level=JUNIOR&page=abc', { 'GET /feed': feed([first]) });
    await screen.findByRole('article');
    // Parâmetro inválido é ignorado, não quebra a tela.
    expect(api.sent('GET /feed')[0]?.query.get('page')).toBe('1');

    await user.click(screen.getByRole('button', { name: 'Sem inglês' }));

    await waitFor(() => expect(api.sent('GET /feed').at(-1)?.query.get('noEnglish')).toBe('true'));
    expect(api.sent('GET /feed').at(-1)?.query.get('level')).toBe('JUNIOR');
    expect(screen.getByRole('button', { name: 'Sem inglês' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    expect(screen.getByTestId('location').textContent).toBe('/');
  });

  it('busca depois que a pessoa para de digitar', async () => {
    const { user, api } = renderApp('/', { 'GET /feed': feed([first]) });

    await user.type(await screen.findByRole('searchbox'), 'react');

    await waitFor(() => expect(api.sent('GET /feed').at(-1)?.query.get('q')).toBe('react'));
    expect(api.sent('GET /feed').filter((r) => r.query.get('q')).length).toBe(1);
  });

  it('descarta com a opção de desfazer', async () => {
    const { user, api } = renderApp('/', {
      'GET /feed': feed([first]),
      [`PUT ${JOB_PATH}/dismissed`]: undefined,
      [`DELETE ${JOB_PATH}/dismissed`]: undefined,
    });

    await user.click(await screen.findByRole('button', { name: 'Descartar' }));
    await user.click(await screen.findByRole('button', { name: 'Desfazer' }));

    await waitFor(() => expect(api.sent(`DELETE ${JOB_PATH}/dismissed`)).toHaveLength(1));
    expect(api.sent(`PUT ${JOB_PATH}/dismissed`)).toHaveLength(1);
  });

  it.each([
    ['Salvar', `PUT ${JOB_PATH}/saved`, 'Vaga salva.'],
    ['Já me candidatei', `PUT ${JOB_PATH}/applied`, 'Marcada como candidatura enviada.'],
  ])('a ação "%s" chama a API e confirma', async (button, route, message) => {
    const { user, api } = renderApp('/', {
      'GET /feed': feed([first]),
      [route]: { id: first.id, stage: 'SAVED', appliedAt: null },
    });

    await user.click(await screen.findByRole('button', { name: button }));

    expect(await screen.findByText(message)).toBeVisible();
    expect(api.sent(route)).toHaveLength(1);
    // A lista é buscada de novo para refletir a mudança.
    await waitFor(() => expect(api.sent('GET /feed').length).toBeGreaterThan(1));
  });

  it('não oferece descartar uma candidatura em andamento', async () => {
    renderApp('/', {
      'GET /feed': feed([
        job({ application: { id: first.id, stage: 'INTERVIEW', appliedAt: null } }),
      ]),
    });

    expect(await screen.findByText('Candidatura: Entrevista')).toBeVisible();
    for (const name of ['Salvar', 'Já me candidatei', 'Descartar']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });

  it('avisa quando a ação falha', async () => {
    const { user } = renderApp('/', {
      'GET /feed': feed([first]),
      [`PUT ${JOB_PATH}/saved`]: reply(500, { code: 'INTERNAL_ERROR', message: 'Erro interno' }),
    });

    await user.click(await screen.findByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Erro interno')).toBeVisible();
  });

  it('convida quem não tem preferências a configurá-las', async () => {
    renderApp('/', { 'GET /profile': { ...profile, preferences: null } });

    expect(await screen.findByRole('link', { name: 'Começar' })).toHaveAttribute(
      'href',
      '/onboarding',
    );
  });
});
