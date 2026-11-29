import { demoResume } from '../../../prisma/seed-data/demo-resume';
import { toAnalysisResult } from './to-analysis-result';

const output = {
  score: 61.6,
  met: [
    { requirement: 'React', evidence: '"Criou telas em React consumindo uma API REST"' },
    { requirement: 'Kubernetes', evidence: 'Operou clusters Kubernetes.' },
  ],
  weaklyShown: [
    {
      requirement: 'Docker',
      evidence: 'Subiu o ambiente local com Docker Compose.',
      advice: 'Cite nas habilidades.',
    },
  ],
  missing: ['AWS', 'AWS', ' '],
  missingKeywords: ['AWS', 'Postgres', 'agendamento', 'Redis'],
  suggestions: [{ section: 'SKILLS' as const, text: 'Inclua Docker.' }],
};

describe('toAnalysisResult', () => {
  const { score, result } = toAnalysisResult(output, demoResume);

  it('confere se o trecho citado existe no currículo', () => {
    expect(result.met.map((item) => item.verified)).toEqual([true, false]);
    expect(result.weaklyShown[0]!.verified).toBe(true);
  });

  it('tira das palavras-chave o que o currículo já tem', () => {
    expect(result.missingKeywords).toEqual(['AWS', 'Redis']);
  });

  it('arredonda a nota, limita ao intervalo e remove repetições', () => {
    expect(score).toBe(62);
    expect(toAnalysisResult({ ...output, score: 140 }, demoResume).score).toBe(100);
    expect(result.missing).toEqual(['AWS']);
  });
});
