import type { ResumeContent } from '@radar/shared';

export type TargetKind = 'text' | 'lines' | 'skills' | 'order';

/** O que a sugestão altera, em palavras, e como editá-la. */
export function describeTarget(
  content: ResumeContent,
  path: string,
): { label: string; kind: TargetKind } {
  if (path === 'summary') return { label: 'Resumo', kind: 'text' };
  if (path === 'skills') return { label: 'Habilidades', kind: 'skills' };
  if (path === 'projects') return { label: 'Ordem dos projetos', kind: 'order' };

  const [, group, id, field] = /^(experiences|projects)\.(.+)\.(\w+)$/.exec(path) ?? [];
  if (group === 'experiences') {
    const item = content.experiences.find((experience) => experience.id === id);
    const name = [item?.role, item?.company].filter(Boolean).join(' — ');
    return { label: `Experiência · ${name}`, kind: 'lines' };
  }
  const name = content.projects.find((project) => project.id === id)?.name ?? '';
  return field === 'description'
    ? { label: `Descrição do projeto · ${name}`, kind: 'text' }
    : { label: `Destaques do projeto · ${name}`, kind: 'lines' };
}
