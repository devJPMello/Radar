import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { reply } from '../../test/fake-api';
import { detail, match } from '../../test/fixtures';
import { renderApp } from '../../test/render';

const vacancy = detail();
const route = `GET /jobs/${vacancy.id}`;

describe('detalhe da vaga', () => {
  it('mostra a nota, o que tem e falta, o resumo e a fonte', async () => {
    renderApp(`/vagas/${vacancy.id}`, { [route]: vacancy });

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(vacancy.title);
    expect(screen.getByRole('heading', { name: 'Você tem' })).toBeVisible();
    expect(screen.getByText('sem dado')).toBeVisible();
    expect(screen.getByText(/Construir interfaces/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Remotive' })).toHaveAttribute(
      'href',
      'https://remotive.com/vaga/1',
    );
    const apply = screen.getByRole('link', { name: /Candidatar-se/ });
    expect(apply).toHaveAttribute('href', vacancy.url);
    expect(apply).toHaveAttribute('rel', 'noopener noreferrer');
    expect(
      screen.getByRole('link', { name: 'Analisar meu currículo para esta vaga' }),
    ).toHaveAttribute('href', `/vagas/${vacancy.id}/curriculo`);
  });

  it('não executa nem carrega nada vindo da descrição', async () => {
    const { container } = renderApp(`/vagas/${vacancy.id}`, {
      [route]: detail({
        description: [
          '[clique](javascript:alert(1))',
          '![rastreio](https://tracker.example/pixel.gif)',
          '<img src="https://tracker.example/outro.gif" onerror="alert(1)">',
          '<script>alert(1)</script>',
          '[site](https://example.com)',
        ].join('\n\n'),
      }),
    });

    expect(await screen.findByRole('link', { name: 'site' })).toHaveAttribute(
      'rel',
      'noopener noreferrer nofollow',
    );
    expect(container.querySelector('img[src]')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
    expect(container.innerHTML).not.toContain('javascript:');
  });

  it('explica por que a vaga está fora do feed', async () => {
    renderApp(`/vagas/${vacancy.id}`, {
      [route]: detail({
        match: { ...match, isEligible: false, exclusionReasons: ['ENGLISH_REQUIRED'] },
      }),
    });

    expect(await screen.findByText('Fora do seu feed pelas preferências:')).toBeVisible();
    expect(screen.getByText('Exige inglês')).toBeVisible();
  });

  it('informa quando a vaga não existe', async () => {
    renderApp('/vagas/inexistente', {
      'GET /jobs/inexistente': reply(404, { code: 'NOT_FOUND', message: 'Vaga não encontrada' }),
    });

    expect(await screen.findByRole('alert')).toHaveTextContent('Vaga não encontrada');
  });
});

describe('cadastro manual', () => {
  const submission = { id: vacancy.id, status: 'PENDING', jobId: null };

  it('pede os dados quando o link não pode ser lido e abre a vaga criada', async () => {
    let attempts = 0;
    const { user, api } = renderApp('/vagas/nova', {
      'POST /jobs/manual': () => {
        attempts += 1;
        return attempts === 1
          ? reply(422, { code: 'MANUAL_DETAILS_REQUIRED', message: 'Informe os dados' })
          : reply(202, submission);
      },
      [`GET /jobs/manual/${vacancy.id}`]: {
        ...submission,
        status: 'COMPLETED',
        jobId: vacancy.id,
      },
      [route]: vacancy,
    });

    await user.type(await screen.findByLabelText('Link da vaga'), 'https://example.com/vaga');
    expect(screen.queryByLabelText('Descrição')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Adicionar' }));

    await user.type(await screen.findByLabelText('Título'), 'Dev Júnior');
    await user.type(screen.getByLabelText('Descrição'), 'Uma descrição '.repeat(5));
    await user.click(screen.getByRole('button', { name: 'Adicionar' }));

    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe(`/vagas/${vacancy.id}`),
    );
    expect(api.sent('POST /jobs/manual')[1]?.body).toEqual({
      url: 'https://example.com/vaga',
      title: 'Dev Júnior',
      description: 'Uma descrição '.repeat(5).trim(),
    });
  });

  it('recusa um endereço inválido sem chamar a API', async () => {
    const { user, api } = renderApp('/vagas/nova');

    await user.type(await screen.findByLabelText('Link da vaga'), 'javascript:alert(1)');
    await user.click(screen.getByRole('button', { name: 'Adicionar' }));

    expect(screen.getByLabelText('Link da vaga')).toHaveAttribute('aria-invalid', 'true');
    expect(api.sent('POST /jobs/manual')).toHaveLength(0);
  });
});
