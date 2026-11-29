import { describe, expect, it } from 'vitest';

import { registerSchema } from './auth';
import { preferencesSchema } from './preferences';
import { resumeContentSchema, type ResumeContent } from './resume';

const emptyResume: ResumeContent = {
  basics: { name: null, headline: null, email: null, phone: null, location: null, links: [] },
  summary: null,
  skills: [],
  experiences: [],
  projects: [],
  education: [],
  certifications: [],
  languages: [],
};

const experience = {
  id: 'exp-1',
  company: 'Acme',
  role: 'Dev',
  location: null,
  startDate: '2024-03',
  endDate: null,
  isCurrent: true,
  highlights: [],
  technologies: [],
};

describe('registerSchema', () => {
  it('normaliza o e-mail', () => {
    const parsed = registerSchema.parse({
      name: ' Ana ',
      email: '  Ana@Example.COM ',
      password: 'senha-bem-grande',
    });
    expect(parsed).toMatchObject({ name: 'Ana', email: 'ana@example.com' });
  });

  it('exige senha com pelo menos 10 caracteres', () => {
    const result = registerSchema.safeParse({
      name: 'Ana',
      email: 'ana@example.com',
      password: 'curta',
    });
    expect(result.success).toBe(false);
  });
});

describe('preferencesSchema', () => {
  const base = {
    stack: [],
    levels: [],
    workModels: [],
    contractTypes: [],
    acceptsEnglish: false,
    minSalary: null,
  };

  it('remove tecnologias repetidas ignorando maiúsculas', () => {
    const parsed = preferencesSchema.parse({ ...base, stack: ['React', 'react', 'Node.js'] });
    expect(parsed.stack).toEqual(['React', 'Node.js']);
  });

  it('não permite buscar nível sênior', () => {
    expect(preferencesSchema.safeParse({ ...base, levels: ['SENIOR'] }).success).toBe(false);
  });
});

describe('resumeContentSchema', () => {
  it('aceita um currículo vazio', () => {
    expect(resumeContentSchema.safeParse(emptyResume).success).toBe(true);
  });

  it.each(['03/2024', '2024-13', 'março de 2024'])('rejeita a data "%s"', (startDate) => {
    const result = resumeContentSchema.safeParse({
      ...emptyResume,
      experiences: [{ ...experience, startDate }],
    });
    expect(result.success).toBe(false);
  });

  it('rejeita identificadores repetidos', () => {
    const result = resumeContentSchema.safeParse({
      ...emptyResume,
      experiences: [experience, experience],
    });
    expect(result.success).toBe(false);
  });

  it('rejeita links executáveis', () => {
    const result = resumeContentSchema.safeParse({
      ...emptyResume,
      basics: { ...emptyResume.basics, links: [{ label: 'x', url: 'javascript:alert(1)' }] },
    });
    expect(result.success).toBe(false);
  });
});
