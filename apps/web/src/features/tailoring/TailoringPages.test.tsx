import type { ResumeAnalysisState, Tailoring } from '@radar/shared';
import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { reply } from '../../test/fake-api';
import { detail, tailoring } from '../../test/fixtures';
import { renderApp } from '../../test/render';

const jobId = detail().id;
const version = { id: '01920000-0000-7000-8000-0000000000e1', version: 1, kind: 'BASE' } as const;

const state = (overrides: Partial<ResumeAnalysisState> = {}): ResumeAnalysisState => ({
  aiAvailable: true,
  resumeVersion: version,
  analysis: {
    id: '01920000-0000-7000-8000-0000000000f1',
    jobId,
    resumeVersion: version,
    status: 'COMPLETED',
    score: 55,
    result: {
      met: [{ requirement: 'React', evidence: 'Criou telas em React.', verified: true }],
      weaklyShown: [],
      missing: ['Kubernetes'],
      missingKeywords: [],
      suggestions: [],
    },
    failureReason: null,
    updatedAt: '2026-11-29T12:00:00.000Z',
  },
  ...overrides,
});

const routes = (overrides: Record<string, object> = {}) => ({
  [`GET /jobs/${jobId}`]: detail(),
  [`GET /jobs/${jobId}/resume-analysis`]: state(),
  [`GET /jobs/${jobId}/tailorings`]: { items: [] },
  [`GET /jobs/${jobId}/cover-letter`]: { aiAvailable: true, coverLetter: null },
  ...overrides,
});

describe('análise do currículo', () => {
  it('mostra a nota, as provas e as lacunas, e oferece o ajuste', async () => {
    const created = tailoring();
    const { user } = renderApp(`/vagas/${jobId}/curriculo`, {
      ...routes(),
      [`POST /jobs/${jobId}/tailorings`]: created,
      [`GET /tailorings/${created.id}`]: created,
    });

    expect(await screen.findByRole('meter')).toHaveAttribute('aria-valuenow', '55');
    expect(screen.getByText('Criou telas em React.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Lacunas' })).toBeInTheDocument();
    await user.click(
      await screen.findByRole('button', { name: 'Ajustar currículo para esta vaga' }),
    );

    expect(await screen.findByRole('heading', { name: 'Currículo ajustado' })).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent(`/ajustes/${created.id}`);
  });

  it('pede a análise quando ainda não há', async () => {
    const { user, api } = renderApp(`/vagas/${jobId}/curriculo`, {
      ...routes({ [`GET /jobs/${jobId}/resume-analysis`]: state({ analysis: null }) }),
      [`POST /jobs/${jobId}/resume-analysis`]: {},
    });

    await user.click(await screen.findByRole('button', { name: 'Analisar meu currículo' }));

    expect(api.sent(`POST /jobs/${jobId}/resume-analysis`)).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /Ajustar currículo/ })).not.toBeInTheDocument();
  });

  it('sem IA, explica por que não dá para pedir', async () => {
    renderApp(
      `/vagas/${jobId}/curriculo`,
      routes({
        [`GET /jobs/${jobId}/resume-analysis`]: state({ analysis: null, aiAvailable: false }),
      }),
    );

    expect(await screen.findByRole('button', { name: 'Analisar meu currículo' })).toBeDisabled();
    expect(screen.getByText(/novas análises ficam indisponíveis/)).toBeInTheDocument();
  });
});

describe('comparação e decisão', () => {
  const value = tailoring();
  const [summary, skills] = value.suggestions;
  const path = `/ajustes/${value.id}`;
  const card = async (name: string) =>
    (await screen.findByRole('heading', { name })).closest('section')!;

  it('mostra os dois lados e impede aceitar o que está bloqueado', async () => {
    renderApp(path, { [`GET /tailorings/${value.id}`]: value });

    const blocked = within(await card('Resumo'));
    expect(blocked.getByText('Original')).toBeInTheDocument();
    expect(blocked.getByText('Ajustado')).toBeInTheDocument();
    expect(blocked.getByText('Kubernetes (tecnologia)')).toBeInTheDocument();
    expect(blocked.getByRole('button', { name: 'Aceitar' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Salvar versão ajustada' })).toBeDisabled();
  });

  it('aceita uma sugestão e libera o salvamento', async () => {
    const accepted: Tailoring = {
      ...value,
      suggestions: [summary!, { ...skills!, decision: 'ACCEPTED' }],
    };
    const key = `PATCH /tailorings/${value.id}/suggestions/${skills!.id}`;
    const { user, api } = renderApp(path, {
      [`GET /tailorings/${value.id}`]: value,
      [key]: accepted,
    });

    await user.click(within(await card('Habilidades')).getByRole('button', { name: 'Aceitar' }));

    expect(api.sent(key)[0]!.body).toEqual({ decision: 'ACCEPTED' });
    expect(await screen.findByRole('button', { name: 'Salvar versão ajustada' })).toBeEnabled();
  });

  it('envia o texto editado e mostra a recusa da API', async () => {
    const key = `PATCH /tailorings/${value.id}/suggestions/${summary!.id}`;
    const { user, api } = renderApp(path, {
      [`GET /tailorings/${value.id}`]: value,
      [key]: reply(400, { code: 'BAD_REQUEST', message: 'O texto não cabe neste campo' }),
    });

    const section = within(await card('Resumo'));
    await user.click(section.getByRole('button', { name: 'Editar' }));
    const input = section.getByRole('textbox', { name: 'Seu texto para Resumo' });
    await user.clear(input);
    await user.type(input, 'Aplicações com React.');
    await user.click(section.getByRole('button', { name: 'Salvar texto' }));

    expect(api.sent(key)[0]!.body).toEqual({ edited: 'Aplicações com React.' });
    expect(await section.findByRole('alert')).toHaveTextContent('não cabe');
  });

  it('depois de salva, compara as notas e oferece o PDF', async () => {
    renderApp(path, {
      [`GET /tailorings/${value.id}`]: tailoring({
        status: 'SAVED',
        resultVersion: { ...version, version: 2, kind: 'TAILORED' },
        scoreBefore: 55,
        scoreAfter: 81,
        afterStatus: 'COMPLETED',
      }),
    });

    expect(await screen.findByText('81')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Baixar PDF da versão 2' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Aceitar' })).not.toBeInTheDocument();
  });
});
