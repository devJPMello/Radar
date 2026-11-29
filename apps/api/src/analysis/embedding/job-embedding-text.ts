import type { JobAnalysis } from '@radar/shared';

const MAX_CHARACTERS = 8_000;

const LEVELS = { INTERN: 'estágio', JUNIOR: 'júnior', MID: 'pleno', SENIOR: 'sênior' } as const;
const WORK_MODELS = { REMOTE: 'remoto', HYBRID: 'híbrido', ONSITE: 'presencial' } as const;

const line = (label: string, values: (string | null)[]): string | null => {
  const present = values.filter(Boolean);
  return present.length ? `${label}: ${present.join(', ')}` : null;
};

/** Mesma estrutura do texto do perfil, para os dois vetores serem comparáveis. */
export function buildJobEmbeddingText(title: string, analysis: JobAnalysis): string {
  const lines = [
    line('Nível procurado', [analysis.realLevel && LEVELS[analysis.realLevel]]),
    line('Modelo de trabalho', [analysis.workModel && WORK_MODELS[analysis.workModel]]),
    line('Título', [title]),
    line('Resumo', [analysis.summary.replaceAll('\n', ' ') || null]),
    line('Habilidades', analysis.stack),
    line('Requisitos', analysis.requiredRequirements),
    line('Diferenciais', analysis.niceToHaveRequirements),
  ];

  return lines.filter(Boolean).join('\n').slice(0, MAX_CHARACTERS);
}
