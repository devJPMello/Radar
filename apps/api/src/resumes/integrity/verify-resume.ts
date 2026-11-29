import type { ResumeContent, Violation, ViolationKind } from '@radar/shared';

import { contentHash } from '../../common/hash';
import {
  buildVocabulary,
  checkText,
  createDetector,
  techKey,
  uniqueViolations,
} from './check-text';
import { experienceEvidence, projectEvidence, resumeEvidence } from './evidence';

export interface IntegrityContext {
  /** O currículo base: a fonte da verdade. */
  base: ResumeContent;
  /** Tecnologias declaradas no perfil. */
  profileSkills: string[];
  /** Tecnologias pedidas pela vaga. */
  jobTerms: string[];
}

const same = (a: unknown, b: unknown) => contentHash(a ?? null) === contentHash(b ?? null);

/** Cria as verificações de um contexto, reaproveitando o vocabulário. */
export function createVerifier({ base, profileSkills, jobTerms }: IntegrityContext) {
  const detector = createDetector(jobTerms);
  const whole = buildVocabulary(resumeEvidence(base, profileSkills), detector);
  const experiences = new Map(
    base.experiences.map((e) => [e.id, buildVocabulary(experienceEvidence(e), detector)]),
  );
  const projects = new Map(
    base.projects.map((p) => [p.id, buildVocabulary(projectEvidence(p), detector)]),
  );

  const unknownSkills = (skills: string[], allowed = whole.technologies): Violation[] =>
    skills
      .filter((skill) => !allowed.has(techKey(skill)))
      .map((value) => ({ kind: 'TECHNOLOGY', value }));

  return {
    /** Texto sobre a trajetória inteira: resumo e carta. */
    text: (text: string): Violation[] => checkText(text, whole, detector),

    /** Itens da lista de habilidades. */
    skills: (skills: string[]): Violation[] => uniqueViolations(unknownSkills(skills)),

    /** Textos de uma experiência: só vale o que é dela. */
    experienceTexts: (id: string, texts: string[]): Violation[] => {
      const vocabulary = experiences.get(id);
      if (!vocabulary) return [{ kind: 'STRUCTURE', value: 'experiência que não existe' }];
      return uniqueViolations(texts.flatMap((text) => checkText(text, vocabulary, detector)));
    },

    /** Textos de um projeto: só vale o que é dele. */
    projectTexts: (id: string, texts: string[]): Violation[] => {
      const vocabulary = projects.get(id);
      if (!vocabulary) return [{ kind: 'STRUCTURE', value: 'projeto que não existe' }];
      return uniqueViolations(texts.flatMap((text) => checkText(text, vocabulary, detector)));
    },

    /**
     * Compara um currículo inteiro com o base. É a última barreira antes de salvar
     * uma versão ajustada: lista tudo o que ela afirma e o base não sustenta.
     */
    resume(tailored: ResumeContent): Violation[] {
      const found: Violation[] = [];
      const add = (kind: ViolationKind, value: string | null) =>
        found.push({ kind, value: value || '(vazio)' });

      if (!same(tailored.basics, base.basics)) add('STRUCTURE', 'dados pessoais ou título');

      if (tailored.summary && tailored.summary !== base.summary) {
        found.push(...this.text(tailored.summary));
      }
      found.push(...unknownSkills(tailored.skills));

      for (const experience of tailored.experiences) {
        const original = base.experiences.find((e) => e.id === experience.id);
        if (!original) {
          add('COMPANY', experience.company ?? experience.role);
          continue;
        }
        if (experience.company !== original.company) add('COMPANY', experience.company);
        if (experience.role !== original.role) add('ROLE', experience.role);
        if (experience.location !== original.location) add('STRUCTURE', experience.location);
        for (const field of ['startDate', 'endDate', 'isCurrent'] as const) {
          if (experience[field] !== original[field]) add('DATE', String(experience[field]));
        }
        const changed = experience.highlights.filter((h) => !original.highlights.includes(h));
        found.push(...this.experienceTexts(experience.id, changed));
        found.push(
          ...unknownSkills(experience.technologies, experiences.get(experience.id)!.technologies),
        );
      }

      for (const project of tailored.projects) {
        const original = base.projects.find((p) => p.id === project.id);
        if (!original) {
          add('STRUCTURE', project.name);
          continue;
        }
        if (project.name !== original.name || project.url !== original.url) {
          add('STRUCTURE', project.name);
        }
        const changed = [project.description, ...project.highlights].filter(
          (text): text is string =>
            !!text && text !== original.description && !original.highlights.includes(text),
        );
        found.push(...this.projectTexts(project.id, changed));
        found.push(...unknownSkills(project.technologies, projects.get(project.id)!.technologies));
      }

      for (const entry of tailored.education) {
        if (!base.education.some((e) => same(e, entry))) add('EDUCATION', entry.institution);
      }
      for (const entry of tailored.certifications) {
        if (!base.certifications.some((c) => same(c, entry))) add('CERTIFICATION', entry.name);
      }
      for (const entry of tailored.languages) {
        if (!base.languages.some((l) => same(l, entry))) add('CLAIM', entry.name);
      }

      return uniqueViolations(found);
    },
  };
}

export type Verifier = ReturnType<typeof createVerifier>;
