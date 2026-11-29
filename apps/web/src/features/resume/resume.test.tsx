import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { reply } from '../../test/fake-api';
import { draft, profile } from '../../test/fixtures';
import { renderApp } from '../../test/render';

const path = `/resumes/versions/${draft.id}`;
const confirmed = { ...draft, status: 'CONFIRMED', confirmedAt: draft.createdAt };

const editorRoutes = {
  [`GET ${path}`]: draft,
  [`PUT ${path}`]: draft,
  [`POST ${path}/confirm`]: confirmed,
};

describe('conferência do currículo', () => {
  it('envia as correções e confirma', async () => {
    const { user, api } = renderApp(`/curriculo/${draft.id}`, editorRoutes);

    const company = await screen.findByLabelText('Empresa');
    await user.clear(company);
    await user.type(screen.getByLabelText('Título profissional'), 'Dev Front-end');
    await user.type(screen.getByLabelText('Tecnologias e habilidades'), 'TypeScript{Enter}');
    await user.type(screen.getByLabelText('Atividades e resultados'), '{Enter}Escreveu testes.');
    await user.click(screen.getByRole('button', { name: 'Confirmar currículo' }));

    await waitFor(() => expect(api.sent(`POST ${path}/confirm`)).toHaveLength(1));
    const { content } = api.sent(`PUT ${path}`)[0]!.body as { content: typeof draft.content };
    expect(content.basics.headline).toBe('Dev Front-end');
    expect(content.skills).toEqual(['React', 'TypeScript']);
    // Campo apagado vira "não informado", e o item mantém o identificador.
    expect(content.experiences[0]).toMatchObject({
      id: 'exp-1',
      company: null,
      isCurrent: true,
      highlights: ['Criou telas.', 'Escreveu testes.'],
    });
  });

  it('aponta campos inválidos sem enviar', async () => {
    const { user, api } = renderApp(`/curriculo/${draft.id}`, editorRoutes);

    const start = await screen.findByLabelText('Início');
    await user.clear(start);
    await user.type(start, 'março');
    await user.click(screen.getByRole('button', { name: 'Confirmar currículo' }));

    expect(await screen.findByText('Há campos a corrigir no formulário.')).toBeVisible();
    expect(start).toHaveAttribute('aria-invalid', 'true');
    expect(api.sent(`PUT ${path}`)).toHaveLength(0);
  });

  it('adiciona e remove itens', async () => {
    const { user, api } = renderApp(`/curriculo/${draft.id}`, editorRoutes);

    await user.click(await screen.findByRole('button', { name: 'Remover experiência 1' }));
    await user.click(screen.getByRole('button', { name: 'Adicionar projeto' }));
    await user.type(screen.getByLabelText('Nome do projeto'), 'Agenda');
    await user.click(screen.getByRole('button', { name: 'Salvar rascunho' }));

    expect(await screen.findByText('Rascunho salvo.')).toBeVisible();
    const { content } = api.sent(`PUT ${path}`)[0]!.body as { content: typeof draft.content };
    expect(content.experiences).toEqual([]);
    expect(content.projects).toMatchObject([{ name: 'Agenda', description: null }]);
    expect(api.sent(`POST ${path}/confirm`)).toHaveLength(0);
  });

  it('oferece revisão para uma versão já confirmada', async () => {
    renderApp(`/curriculo/${draft.id}`, { [`GET ${path}`]: confirmed });

    expect(await screen.findByRole('button', { name: 'Criar revisão' })).toBeVisible();
    expect(screen.queryByLabelText('Empresa')).not.toBeInTheDocument();
  });
});

describe('onboarding', () => {
  const routes = {
    'GET /profile': { ...profile, preferences: null },
    'GET /resumes/uploads': { items: [] },
    'GET /resumes/versions': { items: [] },
  };
  const pdf = () => new File(['%PDF-1.4'], 'cv.pdf', { type: 'application/pdf' });

  it('envia o PDF, acompanha a leitura e abre a conferência', async () => {
    const upload = { id: draft.id, fileName: 'cv.pdf', createdAt: draft.createdAt };
    const { user } = renderApp('/onboarding', {
      ...routes,
      'POST /resumes/uploads': reply(202, {
        ...upload,
        status: 'PENDING',
        failureReason: null,
        resumeVersionId: null,
      }),
      [`GET /resumes/uploads/${draft.id}`]: {
        ...upload,
        status: 'COMPLETED',
        failureReason: null,
        resumeVersionId: draft.id,
      },
      [`GET ${path}`]: draft,
    });

    await user.upload(await screen.findByLabelText('Currículo em PDF'), pdf());

    expect(await screen.findByLabelText('Empresa', {}, { timeout: 4000 })).toHaveValue('Acme');
  });

  it('explica a falta de IA e deixa pular', async () => {
    const { user, api } = renderApp('/onboarding', {
      ...routes,
      'POST /resumes/uploads': reply(503, {
        code: 'AI_NOT_CONFIGURED',
        message: 'A leitura de currículos está indisponível',
      }),
      'PUT /profile/preferences': profile,
    });

    await user.upload(await screen.findByLabelText('Currículo em PDF'), pdf());
    expect(await screen.findByRole('alert')).toHaveTextContent('indisponível');

    await user.click(screen.getByRole('button', { name: 'Pular por enquanto' }));
    await user.click(screen.getByLabelText('Júnior'));
    await user.type(screen.getByLabelText('Tecnologias de interesse'), 'React, Node.js{Enter}');
    await user.type(screen.getByLabelText('Salário mínimo mensal (R$)'), '3500');
    await user.click(screen.getByRole('button', { name: 'Salvar e ver as vagas' }));

    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/'));
    expect(api.sent('PUT /profile/preferences')[0]?.body).toEqual({
      stack: ['React', 'Node.js'],
      levels: ['JUNIOR'],
      workModels: [],
      contractTypes: [],
      acceptsEnglish: false,
      minSalary: 3500,
    });
  });
});
