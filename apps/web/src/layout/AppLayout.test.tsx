import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { setViewport } from '../test/browser';
import { application } from '../test/fixtures';
import { renderApp } from '../test/render';

const navigation = () => screen.findByRole('navigation', { name: 'Principal' });
const location = () => screen.getByTestId('location').textContent;

describe('layout', () => {
  it('marca na barra lateral a tela aberta', async () => {
    const { user } = renderApp('/', { 'GET /applications': { items: [] } });
    const nav = within(await navigation());
    expect(nav.getByRole('link', { name: 'Feed' })).toHaveAttribute('aria-current', 'page');

    await user.click(nav.getByRole('link', { name: 'Painel' }));

    expect(location()).toBe('/painel');
    expect(nav.getByRole('link', { name: 'Painel' })).toHaveAttribute('aria-current', 'page');
    expect(nav.getByRole('link', { name: 'Feed' })).not.toHaveAttribute('aria-current');
  });

  it('recolhe a barra, mantém os nomes e lembra a escolha', async () => {
    const first = renderApp('/');
    await first.user.click(await screen.findByRole('button', { name: 'Recolher menu' }));

    expect(screen.getByRole('button', { name: 'Expandir menu' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(screen.getByRole('link', { name: 'Candidaturas' })).toBeInTheDocument();
    first.unmount();

    renderApp('/');
    expect(await screen.findByRole('button', { name: 'Expandir menu' })).toBeVisible();
  });

  it('avisa no menu quantas candidaturas pedem follow-up', async () => {
    renderApp('/', {
      'GET /applications': {
        items: [application({ stage: 'APPLIED', followUp: { daysWaiting: 18 } })],
      },
    });

    expect(
      await screen.findByRole('link', { name: /Candidaturas.*1 pede follow-up/ }),
    ).toBeVisible();
  });

  it('troca o tema e guarda a preferência', async () => {
    const { user } = renderApp('/');

    await user.click(await screen.findByRole('button', { name: 'Usar tema escuro' }));

    expect(document.documentElement).toHaveClass('dark');
    expect(window.localStorage.getItem('radar:theme')).toBe('dark');
    expect(screen.getByRole('button', { name: 'Usar tema claro' })).toBeVisible();
  });

  it('no celular abre o menu em gaveta, que fecha ao escolher um destino', async () => {
    setViewport('mobile');
    const { user } = renderApp('/');
    const open = await screen.findByRole('button', { name: 'Abrir menu' });
    expect(screen.queryByRole('navigation', { name: 'Principal' })).not.toBeInTheDocument();

    await user.click(open);
    const drawer = within(screen.getByRole('dialog', { name: 'Menu' }));
    await user.click(drawer.getByRole('link', { name: 'Todas as vagas' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(location()).toBe('/vagas');
  });
});
