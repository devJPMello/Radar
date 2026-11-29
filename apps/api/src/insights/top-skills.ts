import { canonicalSkill } from '../matching/scoring/skills';

/**
 * Tecnologias que mais aparecem, contando cada uma uma vez por vaga e juntando
 * grafias ("Node.js", "NodeJS"). O nome exibido é a grafia mais comum.
 */
export function topSkills(perJob: string[][], limit: number): { skill: string; count: number }[] {
  const totals = new Map<string, { count: number; spellings: Map<string, number> }>();

  for (const skills of perJob) {
    const seen = new Set<string>();
    for (const skill of skills) {
      const key = canonicalSkill(skill);
      if (!key || seen.has(key)) continue;
      seen.add(key);

      const entry = totals.get(key) ?? { count: 0, spellings: new Map<string, number>() };
      entry.count += 1;
      entry.spellings.set(skill, (entry.spellings.get(skill) ?? 0) + 1);
      totals.set(key, entry);
    }
  }

  return [...totals.values()]
    .map(({ count, spellings }) => ({
      skill: [...spellings].sort((a, b) => b[1] - a[1])[0]![0],
      count,
    }))
    .sort((a, b) => b.count - a.count || a.skill.localeCompare(b.skill, 'pt-BR'))
    .slice(0, limit);
}
