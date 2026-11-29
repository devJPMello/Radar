import type { ResumeContent } from '@radar/shared';

import type { Evidence } from './check-text';

export type Experience = ResumeContent['experiences'][number];
export type Project = ResumeContent['projects'][number];

const join = (parts: (string | null | undefined)[]) => parts.filter(Boolean).join('\n');

export function experienceEvidence(experience: Experience): Evidence {
  const { company, role, location, startDate, endDate, highlights, technologies } = experience;
  return {
    text: join([company, role, location, startDate, endDate, ...highlights, ...technologies]),
    technologies,
  };
}

export function projectEvidence(project: Project): Evidence {
  const { name, description, url, highlights, technologies } = project;
  return { text: join([name, description, url, ...highlights, ...technologies]), technologies };
}

/**
 * Tudo o que a pessoa afirma: o currículo base e as tecnologias declaradas no
 * perfil. Vale para textos que falam da trajetória inteira (resumo, habilidades,
 * carta). Textos de uma experiência ou de um projeto só valem o que é dele, para
 * uma tecnologia não migrar de um emprego para outro.
 */
export function resumeEvidence(resume: ResumeContent, profileSkills: string[] = []): Evidence {
  const { basics, education, certifications, languages } = resume;
  const sections = [
    ...resume.experiences.map(experienceEvidence),
    ...resume.projects.map(projectEvidence),
  ];
  const technologies = [
    ...resume.skills,
    ...sections.flatMap((section) => section.technologies),
    ...profileSkills,
  ];

  return {
    text: join([
      basics.name,
      basics.headline,
      basics.location,
      resume.summary,
      ...resume.skills,
      ...sections.map((section) => section.text),
      ...education.flatMap((e) => [e.institution, e.degree, e.field, e.startDate, e.endDate]),
      ...certifications.flatMap((c) => [c.name, c.issuer, c.date]),
      // Quem tem certificação listada pode chamá-la assim.
      certifications.length ? 'certificação certificado certificada' : null,
      ...languages.flatMap((language) => [language.name, language.level]),
      ...profileSkills,
    ]),
    technologies,
  };
}
