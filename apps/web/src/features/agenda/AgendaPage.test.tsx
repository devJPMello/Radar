import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { agendaEvent, application, card } from '../../test/fixtures';
import { renderApp } from '../../test/render';

const event = agendaEvent();
const DAY = '/agenda?dia=2026-12-02';
const routes = {
  'GET /agenda': { items: [event] },
  'GET /applications': { items: [] },
};
const dayButton = (name: RegExp) => screen.findByRole('button', { name });

describe('agenda', () => {
  it('mostra o mês e o que está marcado no dia escolhido', async () => {
    const { api } = renderApp(DAY, routes);

    const day = await dayButton(/^2 de dezembro de 2026, 1 compromisso$/);
    expect(day).toHaveAttribute('aria-pressed', 'true');
    const article = within(await screen.findByRole('article'));
    expect(article.getByRole('heading', { name: event.title })).toBeVisible();
    expect(article.getByText('14:00 às 15:00')).toBeVisible();
    expect(article.getByRole('link', { name: event.location! })).toHaveAttribute(
      'target',
      '_blank',
    );
    // A consulta cobre as semanas inteiras exibidas.
    expect(
      api
        .sent('GET /agenda')
        .map((request) => `${request.query.get('from')}:${request.query.get('to')}`),
    ).toContain('2026-11-29:2027-01-02');
  });

  it('não transforma em link um local que não é http', async () => {
    renderApp(DAY, {
      ...routes,
      'GET /agenda': { items: [agendaEvent({ location: 'javascript:alert(1)' })] },
    });

    expect(await screen.findByText('javascript:alert(1)')).toBeVisible();
    expect(screen.queryByRole('link', { name: 'javascript:alert(1)' })).not.toBeInTheDocument();
  });

  it('anda pelos dias com o teclado e troca de mês', async () => {
    const { user } = renderApp(DAY, routes);
    await user.click(await dayButton(/^2 de dezembro de 2026/));

    await user.keyboard('{ArrowDown}{ArrowRight}');

    expect(await dayButton(/^10 de dezembro de 2026$/)).toHaveFocus();
    expect(screen.getByText('Nenhum compromisso neste dia.')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Próximo mês' }));
    expect(screen.getByTestId('location').textContent).toBe('/agenda?dia=2027-01-10');
  });

  it('marca um compromisso no dia escolhido', async () => {
    const { user, api } = renderApp(DAY, {
      ...routes,
      'GET /agenda': { items: [] },
      'POST /agenda': agendaEvent({ title: 'Reunião' }),
    });

    await user.click(await screen.findByRole('button', { name: 'Marcar neste dia' }));
    await user.click(screen.getByRole('button', { name: 'Salvar compromisso' }));
    expect(screen.getByLabelText('Título')).toHaveAttribute('aria-invalid', 'true');
    expect(api.sent('POST /agenda')).toHaveLength(0);

    await user.type(screen.getByLabelText('Título'), 'Reunião');
    await user.type(screen.getByLabelText('Início'), '10:00');
    await user.click(screen.getByRole('button', { name: 'Salvar compromisso' }));

    expect(await screen.findByText('Compromisso marcado.')).toBeVisible();
    expect(api.sent('POST /agenda')[0]?.body).toEqual({
      title: 'Reunião',
      kind: 'MEETING',
      date: '2026-12-02',
      startTime: '10:00',
      endTime: null,
      location: null,
      notes: null,
      applicationId: null,
    });
  });

  it('chega da candidatura com o formulário já ligado a ela', async () => {
    const detail = application({ stage: 'INTERVIEW' });
    const { user, api } = renderApp(`/agenda?novo=1&candidatura=${detail.id}`, {
      ...routes,
      'GET /applications': { items: [card({ stage: 'INTERVIEW' })] },
      'POST /agenda': agendaEvent(),
    });

    await user.type(await screen.findByLabelText('Título'), 'Conversa com o time');
    await waitFor(() =>
      expect(screen.getByLabelText('Candidatura (opcional)')).toHaveValue(detail.id),
    );
    await user.click(screen.getByRole('button', { name: 'Salvar compromisso' }));

    await waitFor(() =>
      expect(api.sent('POST /agenda')[0]?.body).toMatchObject({
        kind: 'INTERVIEW',
        applicationId: detail.id,
      }),
    );
  });

  it('edita e desmarca, pedindo confirmação', async () => {
    const path = `/agenda/${event.id}`;
    const { user, api } = renderApp(DAY, {
      ...routes,
      [`PUT ${path}`]: event,
      [`DELETE ${path}`]: undefined,
    });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);

    await user.click(await screen.findByRole('button', { name: `Editar ${event.title}` }));
    await user.clear(screen.getByLabelText('Título'));
    await user.type(screen.getByLabelText('Título'), 'Entrevista final');
    await user.click(screen.getByRole('button', { name: 'Salvar compromisso' }));
    await waitFor(() =>
      expect(api.sent(`PUT ${path}`)[0]?.body).toMatchObject({ title: 'Entrevista final' }),
    );

    const remove = await screen.findByRole('button', { name: `Desmarcar ${event.title}` });
    await user.click(remove);
    expect(api.sent(`DELETE ${path}`)).toHaveLength(0);
    await user.click(remove);

    await waitFor(() => expect(api.sent(`DELETE ${path}`)).toHaveLength(1));
    expect(confirm).toHaveBeenCalledTimes(2);
  });
});
