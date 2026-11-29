import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { analysisFixture } from '../../../test/fixtures/analysis';
import { computeAlerts } from './compute-alerts';
import { loadScoringConfig } from './scoring-config';
import { canonicalSkill, compareSkills } from './skills';
import { levelFromTitle } from './title-level';

const config = loadScoringConfig();

describe('levelFromTitle', () => {
  it.each([
    ['Estágio em Desenvolvimento', 'INTERN'],
    ['Dev Backend Jr.', 'JUNIOR'],
    ['Software Engineer, Early Career', 'JUNIOR'],
    ['Desenvolvedor Júnior/Pleno', 'JUNIOR'],
    ['Analista PL', 'MID'],
    ['Desenvolvedor Pleno/Sênior', 'MID'],
    ['Sr Software Engineer', 'SENIOR'],
    ['Tech Lead', 'SENIOR'],
    ['Engenheiro Especialista', 'SENIOR'],
  ])('"%s" é %s', (title, level) => {
    expect(levelFromTitle(title)).toBe(level);
  });

  it.each(['Desenvolvedor PL/SQL', 'Internal Tools Developer', 'Desenvolvedor Back-end'])(
    '"%s" não anuncia nível',
    (title) => {
      expect(levelFromTitle(title)).toBeNull();
    },
  );
});

describe('canonicalSkill', () => {
  it.each([
    ['Node.js', 'node JS'],
    ['React.js', 'React'],
    ['Postgres', 'PostgreSQL'],
    ['C Sharp', 'C#'],
    ['.NET 8', 'dotnet'],
    ['Java 17', 'java'],
    ['APIs REST', 'RESTful'],
    ['K8s', 'Kubernetes'],
  ])('"%s" e "%s" são a mesma tecnologia', (a, b) => {
    expect(canonicalSkill(a)).toBe(canonicalSkill(b));
  });

  it.each([
    ['Java', 'JavaScript'],
    ['C', 'C++'],
    ['C', 'C#'],
    ['React', 'React Native'],
    ['Git', 'GitHub'],
  ])('"%s" e "%s" são diferentes', (a, b) => {
    expect(canonicalSkill(a)).not.toBe(canonicalSkill(b));
  });
});

describe('compareSkills', () => {
  it('reconhece o que uma tecnologia implica, nunca o contrário', () => {
    expect(
      compareSkills(['JavaScript', 'SQL', 'Node.js'], ['TypeScript', 'MySQL', 'NestJS']),
    ).toEqual({ matched: ['JavaScript', 'SQL', 'Node.js'], missing: [] });
    expect(compareSkills(['TypeScript'], ['JavaScript']).missing).toEqual(['TypeScript']);
  });

  it('conta uma vez cada tecnologia da vaga', () => {
    expect(compareSkills(['Node', 'Node.js'], [])).toEqual({ matched: [], missing: ['Node'] });
  });
});

describe('computeAlerts', () => {
  const now = new Date('2026-11-29T12:00:00Z');
  const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000);
  const alerts = (analysis: Parameters<typeof analysisFixture>[0] | null, age = 1) =>
    computeAlerts(
      {
        publishedAt: daysAgo(age),
        analysis: analysis === null ? null : analysisFixture(analysis),
      },
      config.alerts,
      now,
    );

  it.each([
    [3, ['JUNIOR_ONLY_IN_TITLE']],
    [5, ['JUNIOR_ONLY_IN_TITLE']],
    [2, []],
    [null, []],
  ])('título júnior pedindo %p anos gera %p', (minYearsExperience, expected) => {
    expect(alerts({ minYearsExperience })).toEqual(expected);
  });

  it('não acusa "júnior só no título" quando o título não diz júnior', () => {
    expect(alerts({ titleLevel: 'MID', minYearsExperience: 5 })).toEqual([]);
  });

  it.each([[null], [{ min: null, max: null, currency: 'BRL', period: 'MONTH' as const }]])(
    'avisa que o salário não foi informado',
    (salary) => {
      expect(alerts({ salary })).toEqual(['SALARY_NOT_INFORMED']);
    },
  );

  it('considera antiga só a vaga com mais de 30 dias', () => {
    expect(alerts({}, 30)).toEqual([]);
    expect(alerts({}, 31)).toEqual(['OLD_POSTING']);
  });

  it('sem análise, só fala da idade', () => {
    expect(alerts(null, 45)).toEqual(['OLD_POSTING']);
  });
});

describe('loadScoringConfig', () => {
  const write = (content: object) => {
    const path = join(mkdtempSync(join(tmpdir(), 'radar-')), 'scoring.json');
    writeFileSync(path, JSON.stringify(content));
    return path;
  };

  it.each([
    ['um peso negativo', { weights: { ...config.weights, stack: -1 } }],
    ['todos os pesos zerados', { weights: { stack: 0, level: 0, similarity: 0, salary: 0 } }],
    ['um intervalo de semelhança invertido', { similarity: { floor: 0.9, ceiling: 0.1 } }],
    ['um campo desconhecido', { peso: 1 }],
  ])('recusa %s', (_name, change) => {
    expect(() => loadScoringConfig(write({ ...config, ...change }))).toThrow(/inválida/);
  });
});
