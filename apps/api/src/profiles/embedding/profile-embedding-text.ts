import type { Preferences, ResumeContent } from '@radar/shared';

const MAX_CHARACTERS = 8_000;

const LEVELS = { INTERN: 'estágio', JUNIOR: 'júnior', MID: 'pleno' } as const;
const WORK_MODELS = { REMOTE: 'remoto', HYBRID: 'híbrido', ONSITE: 'presencial' } as const;

const line = (label: string, values: (string | null)[]): string | null => {
  const present = values.filter(Boolean);
  return present.length ? `${label}: ${present.join(', ')}` : null;
};

/**
 * Texto que representa o perfil na busca por similaridade. Leva apenas o que diz
 * respeito ao trabalho: nome, contatos, empresas e instituições ficam de fora,
 * por privacidade e porque não ajudam a comparar com vagas.
 */
export function buildProfileEmbeddingText(resume: ResumeContent, preferences: Preferences): string {
  const lines = [
    line(
      'Nível procurado',
      preferences.levels.map((level) => LEVELS[level]),
    ),
    line(
      'Modelo de trabalho',
      preferences.workModels.map((model) => WORK_MODELS[model]),
    ),
    line('Tecnologias de interesse', preferences.stack),
    line('Título', [resume.basics.headline]),
    line('Resumo', [resume.summary]),
    line('Habilidades', resume.skills),
    ...resume.experiences.map((experience) =>
      line(`Experiência como ${experience.role}`, [
        ...experience.technologies,
        ...experience.highlights,
      ]),
    ),
    ...resume.projects.map((project) =>
      line('Projeto', [project.description, ...project.technologies, ...project.highlights]),
    ),
    line(
      'Formação',
      resume.education.map((e) => [e.degree, e.field].filter(Boolean).join(' em ')),
    ),
    line(
      'Certificações',
      resume.certifications.map((certification) => certification.name),
    ),
    line(
      'Idiomas',
      resume.languages.map((l) => [l.name, l.level].filter(Boolean).join(' ')),
    ),
  ];

  return lines.filter(Boolean).join('\n').slice(0, MAX_CHARACTERS);
}
