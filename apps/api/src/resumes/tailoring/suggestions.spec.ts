import { demoResume as base } from '../../../prisma/seed-data/demo-resume';
import { applyChanges, fitsTarget, toProposals } from './suggestions';
import type { TailoringOutput } from './tailoring.schema';

const empty: TailoringOutput = {
  summary: null,
  skills: null,
  experiences: [],
  projects: [],
  projectOrder: null,
};
const twoProjects = {
  ...base,
  projects: [...base.projects, { ...base.projects[0]!, id: 'proj-2', name: 'Agenda' }],
};

describe('toProposals', () => {
  it('ignora o que não muda nada', () => {
    const output: TailoringOutput = {
      ...empty,
      summary: { text: `  ${base.summary}  `, rationale: '' },
      skills: { items: base.skills, rationale: '' },
      projects: [{ id: 'proj-1', description: null, highlights: [], rationale: '' }],
    };
    expect(toProposals(base, output)).toEqual([]);
  });

  it('separa cada campo alterado e guarda o original', () => {
    const output: TailoringOutput = {
      ...empty,
      projects: [
        {
          id: 'proj-1',
          description: 'API de empréstimos.',
          highlights: ['Modelou o banco.'],
          rationale: 'Mais direto.',
        },
      ],
    };

    expect(toProposals(base, output)).toEqual([
      {
        section: 'PROJECTS',
        targetPath: 'projects.proj-1.description',
        original: base.projects[0]!.description,
        suggested: 'API de empréstimos.',
        rationale: 'Mais direto.',
      },
      expect.objectContaining({ targetPath: 'projects.proj-1.highlights' }),
    ]);
  });

  it('só aceita a ordem de projetos que for uma permutação', () => {
    const order = (ids: string[]) =>
      toProposals(twoProjects, { ...empty, projectOrder: { ids, rationale: '' } });

    expect(order(['proj-2', 'proj-1'])).toHaveLength(1);
    expect(order(['proj-2'])).toEqual([]);
    expect(order(['proj-2', 'proj-9'])).toEqual([]);
    expect(order(['proj-1', 'proj-2'])).toEqual([]);
  });
});

describe('fitsTarget', () => {
  it('recusa formato errado, lista vazia, excesso de tamanho e alvo desconhecido', () => {
    expect(fitsTarget(base, 'summary', ['texto'])).toBe(false);
    expect(fitsTarget(base, 'skills', [])).toBe(false);
    expect(fitsTarget(base, 'skills', ['a'.repeat(61)])).toBe(false);
    expect(fitsTarget(base, 'experiences.exp-1.company', 'Outra')).toBe(false);
    expect(fitsTarget(base, 'basics.headline', 'Sênior')).toBe(false);
  });
});

describe('applyChanges', () => {
  it('aplica só o que foi aceito e não altera o original', () => {
    const before = structuredClone(twoProjects);
    const result = applyChanges(twoProjects, [
      { targetPath: 'projects', value: ['proj-2', 'proj-1'] },
      { targetPath: 'projects.proj-1.highlights', value: ['Modelou o banco.'] },
      { targetPath: 'summary', value: 'Resumo novo.' },
    ]);

    expect(result.projects.map((p) => p.id)).toEqual(['proj-2', 'proj-1']);
    expect(result.projects[1]!.highlights).toEqual(['Modelou o banco.']);
    expect(result.summary).toBe('Resumo novo.');
    expect(result.experiences).toEqual(base.experiences);
    expect(twoProjects).toEqual(before);
  });

  it('recusa alteração fora dos alvos permitidos', () => {
    expect(() => applyChanges(base, [{ targetPath: 'education', value: 'x' }])).toThrow();
  });
});
