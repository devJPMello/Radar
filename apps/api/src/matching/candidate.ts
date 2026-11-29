import { type Preferences, type ResumeContent, uniqueStrings } from '@radar/shared';

import type { Candidate } from './scoring/compute-match';

/** Para quem ainda não salvou preferências: nada é filtrado. */
export const NO_PREFERENCES: Preferences = {
  stack: [],
  levels: [],
  workModels: [],
  contractTypes: [],
  acceptsEnglish: true,
  minSalary: null,
};

/** O que a pessoa tem: tecnologias do currículo base e as declaradas no perfil. */
export function toCandidate(
  preferences: Preferences | null,
  resume: ResumeContent | null,
): Candidate {
  const fromResume = resume
    ? [
        ...resume.skills,
        ...resume.experiences.flatMap((experience) => experience.technologies),
        ...resume.projects.flatMap((project) => project.technologies),
      ]
    : [];

  return {
    preferences: preferences ?? NO_PREFERENCES,
    skills: uniqueStrings([...fromResume, ...(preferences?.stack ?? [])]),
  };
}
