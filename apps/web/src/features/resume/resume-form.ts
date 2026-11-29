import type { ResumeContent } from '@radar/shared';

/** Campo opcional em branco vira "não informado". */
export function emptyToNull(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  return value.trim() || null;
}

export const optional = { setValueAs: emptyToNull };

const newId = () => crypto.randomUUID();

export const newExperience = (): ResumeContent['experiences'][number] => ({
  id: newId(),
  company: null,
  role: '',
  location: null,
  startDate: null,
  endDate: null,
  isCurrent: false,
  highlights: [],
  technologies: [],
});

export const newProject = (): ResumeContent['projects'][number] => ({
  id: newId(),
  name: '',
  description: null,
  url: null,
  highlights: [],
  technologies: [],
});

export const newEducation = (): ResumeContent['education'][number] => ({
  id: newId(),
  institution: '',
  degree: null,
  field: null,
  startDate: null,
  endDate: null,
});

export const newCertification = (): ResumeContent['certifications'][number] => ({
  id: newId(),
  name: '',
  issuer: null,
  date: null,
});
