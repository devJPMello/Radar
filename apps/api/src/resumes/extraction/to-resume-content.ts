import {
  RESUME_LIMITS,
  type ResumeContent,
  resumeContentSchema,
  UNSAFE_URL_PATTERN,
  uniqueStrings,
} from '@radar/shared';

import type { Extraction } from './extraction.schema';

function clean(value: string | null, max: number = RESUME_LIMITS.shortText): string | null {
  const trimmed = value?.trim().slice(0, max).trim();
  return trimmed || null;
}

function cleanList(values: string[], maxItems: number, maxLength: number): string[] {
  return values
    .map((value) => clean(value, maxLength))
    .filter((value) => value !== null)
    .slice(0, maxItems);
}

const skills = (values: string[], max: number) =>
  uniqueStrings(cleanList(values, Number.MAX_SAFE_INTEGER, RESUME_LIMITS.skill)).slice(0, max);

const highlights = (values: string[]) =>
  cleanList(values, RESUME_LIMITS.highlights, RESUME_LIMITS.highlight);

function safeUrl(value: string | null): string | null {
  const url = clean(value, RESUME_LIMITS.url);
  return url && !UNSAFE_URL_PATTERN.test(url) ? url : null;
}

/** Descarta itens sem o campo que os identifica e numera os que restam. */
function items<Input, Output>(
  inputs: Input[],
  max: number,
  prefix: string,
  map: (input: Input) => Omit<Output, 'id'> | null,
): (Output & { id: string })[] {
  return inputs
    .map(map)
    .filter((item) => item !== null)
    .slice(0, max)
    .map((item, index) => ({ ...item, id: `${prefix}-${index + 1}` }) as Output & { id: string });
}

/** Normaliza a resposta da IA para o formato armazenado. Nada é acrescentado. */
export function toResumeContent(extraction: Extraction): ResumeContent {
  const { basics } = extraction;

  return resumeContentSchema.parse({
    basics: {
      name: clean(basics.name),
      headline: clean(basics.headline),
      email: clean(basics.email),
      phone: clean(basics.phone),
      location: clean(basics.location),
      links: basics.links
        .flatMap((link) => {
          const url = safeUrl(link.url);
          return url ? [{ label: clean(link.label) ?? 'Link', url }] : [];
        })
        .slice(0, RESUME_LIMITS.links),
    },
    summary: clean(extraction.summary, RESUME_LIMITS.longText),
    skills: skills(extraction.skills, RESUME_LIMITS.skills),
    experiences: items<Extraction['experiences'][number], ResumeContent['experiences'][number]>(
      extraction.experiences,
      RESUME_LIMITS.experiences,
      'exp',
      (experience) => {
        const company = clean(experience.company);
        const role = clean(experience.role);
        // Sem cargo nem empresa não há experiência identificável.
        const title = role ?? company;
        if (!title) return null;
        return {
          company,
          role: title,
          location: clean(experience.location),
          startDate: experience.startDate,
          endDate: experience.endDate,
          isCurrent: experience.isCurrent,
          highlights: highlights(experience.highlights),
          technologies: skills(experience.technologies, RESUME_LIMITS.technologies),
        };
      },
    ),
    projects: items<Extraction['projects'][number], ResumeContent['projects'][number]>(
      extraction.projects,
      RESUME_LIMITS.projects,
      'proj',
      (project) => {
        const name = clean(project.name);
        if (!name) return null;
        return {
          name,
          description: clean(project.description, RESUME_LIMITS.longText),
          url: safeUrl(project.url),
          highlights: highlights(project.highlights),
          technologies: skills(project.technologies, RESUME_LIMITS.technologies),
        };
      },
    ),
    education: items<Extraction['education'][number], ResumeContent['education'][number]>(
      extraction.education,
      RESUME_LIMITS.education,
      'edu',
      (education) => {
        const institution = clean(education.institution);
        if (!institution) return null;
        return {
          institution,
          degree: clean(education.degree),
          field: clean(education.field),
          startDate: education.startDate,
          endDate: education.endDate,
        };
      },
    ),
    certifications: items<
      Extraction['certifications'][number],
      ResumeContent['certifications'][number]
    >(extraction.certifications, RESUME_LIMITS.certifications, 'cert', (certification) => {
      const name = clean(certification.name);
      if (!name) return null;
      return { name, issuer: clean(certification.issuer), date: certification.date };
    }),
    languages: extraction.languages
      .flatMap((language) => {
        const name = clean(language.name);
        return name ? [{ name, level: clean(language.level) }] : [];
      })
      .slice(0, RESUME_LIMITS.languages),
  });
}
