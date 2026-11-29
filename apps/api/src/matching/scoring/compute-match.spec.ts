import type { JobAnalysis, Preferences } from '@radar/shared';

import { analysisFixture, preferencesFixture } from '../../../test/fixtures/analysis';
import { computeMatch, scoringVersion } from './compute-match';
import { loadScoringConfig, type ScoringConfig } from './scoring-config';

const config = loadScoringConfig();

interface Scenario {
  job?: Partial<JobAnalysis>;
  preferences?: Partial<Preferences>;
  skills?: string[];
  similarity?: number | null;
  config?: ScoringConfig;
}

const match = (scenario: Scenario = {}) =>
  computeMatch(
    {
      job: analysisFixture(scenario.job),
      candidate: {
        preferences: preferencesFixture(scenario.preferences),
        skills: scenario.skills ?? ['Node.js', 'TypeScript', 'PostgreSQL', 'Docker'],
      },
      similarity: scenario.similarity === undefined ? 0.8 : scenario.similarity,
    },
    scenario.config ?? config,
  );

describe('computeMatch', () => {
  it('dá 100 quando tudo combina', () => {
    expect(match()).toMatchObject({
      score: 100,
      stackScore: 100,
      levelScore: 100,
      similarityScore: 100,
      salaryScore: 100,
      isEligible: true,
      exclusionReasons: [],
    });
  });

  it('combina os componentes pelos pesos da configuração', () => {
    // stack 50 × 40, nível 40 × 25, semelhança 100 × 25, salário 100 × 10
    const result = match({ skills: ['Node.js', 'TypeScript'], job: { realLevel: 'MID' } });

    expect(result).toMatchObject({ stackScore: 50, levelScore: 40, score: 65 });
  });

  it('muda o resultado quando os pesos mudam', () => {
    const onlyStack = {
      ...config,
      weights: { stack: 1, level: 0, similarity: 0, salary: 0 },
    };

    expect(match({ skills: ['Docker'], config: onlyStack }).score).toBe(25);
  });

  it('diz o que a pessoa tem e o que falta', () => {
    const result = match({ skills: ['nodejs', 'Postgres'] });

    expect(result.matchedSkills).toEqual(['Node.js', 'PostgreSQL']);
    expect(result.missingSkills).toEqual(['TypeScript', 'Docker']);
  });

  it('usa a nota neutra quando falta dado, sem inflar o score', () => {
    const result = match({
      job: { stack: [], realLevel: null, salary: null },
      similarity: null,
    });

    expect(result).toMatchObject({
      score: config.missingComponentScore,
      stackScore: null,
      levelScore: null,
      similarityScore: null,
      salaryScore: null,
      isEligible: true,
    });
  });

  it.each([
    [0.8, 100],
    [0.95, 100],
    [0.55, 50],
    [0.3, 0],
    [-0.2, 0],
  ])('converte a semelhança %f em %i', (similarity, expected) => {
    expect(match({ similarity }).similarityScore).toBe(expected);
  });

  describe('salário', () => {
    const salary = (min: number | null, max: number | null, currency = 'BRL', period = 'MONTH') =>
      ({ salary: { min, max, currency, period } }) as Partial<JobAnalysis>;

    it.each([
      ['todo o intervalo atende', salary(3_500, 5_000), 100],
      ['metade do intervalo atende', salary(2_500, 4_500), 75],
      ['só o teto empata', salary(2_000, 3_500), 50],
      ['só há um valor suficiente', salary(null, 4_000), 100],
    ])('quando %s', (_name, job, expected) => {
      expect(match({ job })).toMatchObject({ salaryScore: expected, isEligible: true });
    });

    it('elimina quando nem o teto alcança o mínimo', () => {
      expect(match({ job: salary(2_000, 3_000) })).toMatchObject({
        salaryScore: 0,
        exclusionReasons: ['SALARY_BELOW_MINIMUM'],
      });
    });

    it.each([
      ['anual em dólar', salary(40_000, 50_000, 'USD', 'YEAR'), 100],
      ['por hora em dólar', salary(2, 3, 'USD', 'HOUR'), 0],
    ])('converte valor %s', (_name, job, expected) => {
      expect(match({ job }).salaryScore).toBe(expected);
    });

    it('não compara moeda sem câmbio configurado', () => {
      expect(match({ job: salary(1, 2, 'JPY') })).toMatchObject({
        salaryScore: null,
        isEligible: true,
      });
    });
  });

  describe('filtros eliminatórios', () => {
    it.each<[string, Scenario, string]>([
      ['exige inglês', { job: { requiresEnglish: true } }, 'ENGLISH_REQUIRED'],
      ['é presencial', { job: { workModel: 'ONSITE' } }, 'WORK_MODEL_MISMATCH'],
      [
        'é só PJ',
        { job: { contractType: 'PJ' }, preferences: { contractTypes: ['CLT'] } },
        'CONTRACT_MISMATCH',
      ],
      ['é dois níveis acima', { job: { realLevel: 'SENIOR' } }, 'LEVEL_MISMATCH'],
    ])('elimina a vaga que %s', (_name, scenario, reason) => {
      expect(match(scenario)).toMatchObject({ isEligible: false, exclusionReasons: [reason] });
    });

    it('acumula todos os motivos', () => {
      const result = match({
        job: { requiresEnglish: true, workModel: 'ONSITE', realLevel: 'SENIOR' },
      });

      expect(result.exclusionReasons).toEqual([
        'ENGLISH_REQUIRED',
        'LEVEL_MISMATCH',
        'WORK_MODEL_MISMATCH',
      ]);
    });

    it('não elimina inglês de quem aceita', () => {
      const result = match({
        job: { requiresEnglish: true },
        preferences: { acceptsEnglish: true },
      });

      expect(result.isEligible).toBe(true);
    });

    it('não elimina por dados que o anúncio não informa', () => {
      const result = match({
        job: {
          requiresEnglish: null,
          workModel: null,
          contractType: null,
          realLevel: null,
          salary: null,
        },
      });

      expect(result.isEligible).toBe(true);
    });

    it('não filtra critérios deixados em branco', () => {
      const result = match({
        job: { workModel: 'ONSITE', contractType: 'PJ', realLevel: 'SENIOR' },
        preferences: { workModels: [], contractTypes: [], levels: [], minSalary: null },
      });

      expect(result).toMatchObject({ isEligible: true, levelScore: null, salaryScore: null });
    });

    it('aceita contrato de estágio para quem procura estágio', () => {
      const result = match({
        job: { contractType: 'INTERNSHIP', realLevel: 'INTERN' },
        preferences: { levels: ['INTERN'], contractTypes: ['CLT'], minSalary: null },
      });

      expect(result.isEligible).toBe(true);
    });
  });
});

describe('scoringVersion', () => {
  it('muda junto com a configuração', () => {
    const changed = { ...config, missingComponentScore: 10 };

    expect(scoringVersion(changed)).not.toBe(scoringVersion(config));
    expect(scoringVersion(config)).toBe(scoringVersion(loadScoringConfig()));
  });
});
