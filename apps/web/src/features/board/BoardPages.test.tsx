import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { reply } from '../../test/fake-api';
import { application, card, draft } from '../../test/fixtures';
import { renderApp } from '../../test/render';

const saved = card();
const waiting = card({
  id: '01920000-0000-7000-8000-0000000000c2',
  stage: 'APPLIED',
  followUp: { daysWaiting: 18 },
  appliedAt: '2026-11-10T12:00:00.000Z',
  resumeVersion: { id: draft.id, version: 2, kind: 'BASE' },
  job: { ...saved.job, title: 'Programador Júnior', company: 'Software Hipotético' },
});
const MOVE = `PUT /applications/${saved.id}/position`;

const column = (name: RegExp) => within(screen.getByRole('region', { name }));

describe('quadro', () => {
  const routes = { 'GET /applications': { items: [saved, waiting] } };

  it('mostra as seis colunas, os cartões e a sugestão de follow-up', async () => {
    renderApp('/candidaturas', routes);

    await screen.findByRole('heading', { name: 'Candidaturas', level: 1 });
    expect(await screen.findAllByRole('region')).toHaveLength(6);
    expect(column(/^Salva/).getByRole('link', { name: saved.job.title })).toBeVisible();
    expect(column(/^Aplicada/).getByText('Sem retorno há 18 dias')).toBeVisible();
    expect(column(/^Aplicada/).getByText('Currículo v2')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Vale um follow-up' })).toBeVisible();
    expect(screen.getByRole('button', { name: `Arrastar ${saved.job.title}` })).toBeVisible();
  });

  it('move pelo seletor, atualizando a tela antes da resposta', async () => {
    let moved = false;
    const { user, api } = renderApp('/candidaturas', {
      'GET /applications': () => ({
        items: moved ? [waiting, { ...saved, stage: 'APPLIED', position: 1 }] : [saved, waiting],
      }),
      [MOVE]: () => {
        moved = true;
        return { ...saved, stage: 'APPLIED', position: 1 };
      },
    });

    await user.selectOptions(
      await screen.findByLabelText(`Mover ${saved.job.title} para`),
      'APPLIED',
    );

    expect(column(/^Aplicada/).getByRole('link', { name: saved.job.title })).toBeVisible();
    await waitFor(() => expect(api.sent(MOVE)).toHaveLength(1));
    expect(api.sent(MOVE)[0]?.body).toEqual({ stage: 'APPLIED', position: 1 });
  });

  it('desfaz o movimento quando a API recusa', async () => {
    const { user } = renderApp('/candidaturas', {
      ...routes,
      [MOVE]: reply(500, { code: 'INTERNAL_ERROR', message: 'Erro interno' }),
    });

    await user.selectOptions(
      await screen.findByLabelText(`Mover ${saved.job.title} para`),
      'OFFER',
    );

    expect(await screen.findByText('Erro interno')).toBeVisible();
    await waitFor(() =>
      expect(column(/^Salva/).getByRole('link', { name: saved.job.title })).toBeVisible(),
    );
    expect(column(/^Proposta/).queryByRole('link')).not.toBeInTheDocument();
  });

  it('explica o quadro vazio', async () => {
    renderApp('/candidaturas', { 'GET /applications': { items: [] } });

    expect(await screen.findByText('Seu quadro está vazio')).toBeVisible();
  });
});

describe('candidatura', () => {
  const detail = application({ stage: 'APPLIED', followUp: { daysWaiting: 16 } });
  const path = `/applications/${detail.id}`;
  const routes = {
    [`GET ${path}`]: detail,
    'GET /resumes/versions': {
      items: [
        { ...draft, status: 'CONFIRMED' },
        { ...draft, id: '01920000-0000-7000-8000-0000000000b2', version: 2 },
      ],
    },
  };

  it('salva só o que mudou', async () => {
    const { user, api } = renderApp(`/candidaturas/${detail.id}`, {
      ...routes,
      [`PATCH ${path}`]: { ...detail, notes: 'Falei com a Joana' },
    });

    const save = await screen.findByRole('button', { name: 'Salvar' });
    expect(save).toBeDisabled();
    await user.type(screen.getByLabelText('Anotações'), 'Falei com a Joana');
    await user.selectOptions(screen.getByLabelText('Currículo enviado'), draft.id);
    await user.click(save);

    expect(await screen.findByText('Candidatura salva.')).toBeVisible();
    expect(api.sent(`PATCH ${path}`)[0]?.body).toEqual({
      notes: 'Falei com a Joana',
      resumeVersionId: draft.id,
    });
  });

  it('só oferece versões confirmadas do currículo', async () => {
    renderApp(`/candidaturas/${detail.id}`, routes);

    const select = await screen.findByLabelText('Currículo enviado');
    await waitFor(() => expect(within(select).getAllByRole('option')).toHaveLength(2));
    expect(within(select).queryByText(/Versão 2/)).not.toBeInTheDocument();
  });

  it('registra o follow-up e mostra o histórico', async () => {
    const { user, api } = renderApp(`/candidaturas/${detail.id}`, {
      ...routes,
      [`POST ${path}/follow-up`]: { ...detail, followUp: null },
    });

    expect(await screen.findByText('Entrou em Salva')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Já fiz o follow-up' }));

    expect(await screen.findByText('Follow-up registrado.')).toBeVisible();
    expect(api.sent(`POST ${path}/follow-up`)).toHaveLength(1);
  });

  it('pede o motivo apenas quando encerrada', async () => {
    renderApp(`/candidaturas/${detail.id}`, routes);

    await screen.findByLabelText('Anotações');
    expect(screen.queryByLabelText('Motivo do encerramento')).not.toBeInTheDocument();
  });

  it('só remove depois de confirmar', async () => {
    const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValue(true);
    const { user, api } = renderApp(`/candidaturas/${detail.id}`, {
      ...routes,
      [`DELETE ${path}`]: undefined,
      'GET /applications': { items: [] },
    });
    vi.stubGlobal('confirm', confirm);

    const remove = await screen.findByRole('button', { name: 'Remover candidatura' });
    await user.click(remove);
    expect(api.sent(`DELETE ${path}`)).toHaveLength(0);

    await user.click(remove);
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/candidaturas'));
    expect(api.sent(`DELETE ${path}`)).toHaveLength(1);
  });
});
