import { z } from 'zod';

import { uniqueStrings } from './strings';

/** Limites do currículo estruturado, usados também ao interpretar a resposta da IA. */
export const RESUME_LIMITS = {
  shortText: 200,
  highlight: 600,
  longText: 3000,
  url: 500,
  skill: 60,
  skills: 150,
  technologies: 50,
  highlights: 30,
  experiences: 30,
  projects: 30,
  education: 20,
  certifications: 30,
  languages: 15,
  links: 10,
} as const;

/** "2024" ou "2024-03". */
export const PARTIAL_DATE_PATTERN = /^\d{4}(-(0[1-9]|1[0-2]))?$/;

/** Bloqueia esquemas executáveis em links que serão exibidos como clicáveis. */
export const UNSAFE_URL_PATTERN = /^\s*(javascript|data|vbscript|file):/i;

const shortText = z.string().trim().min(1).max(RESUME_LIMITS.shortText);
const longText = z.string().trim().min(1).max(RESUME_LIMITS.longText);
const partialDate = z.string().regex(PARTIAL_DATE_PATTERN, 'Use AAAA ou AAAA-MM');
const url = z
  .string()
  .trim()
  .min(1)
  .max(RESUME_LIMITS.url)
  .refine((value) => !UNSAFE_URL_PATTERN.test(value), 'Endereço não permitido');
const itemId = z.string().min(1).max(40);
const skillList = (max: number) =>
  z.array(z.string().trim().min(1).max(RESUME_LIMITS.skill)).max(max).transform(uniqueStrings);
const highlights = z
  .array(z.string().trim().min(1).max(RESUME_LIMITS.highlight))
  .max(RESUME_LIMITS.highlights);

/** Itens são identificados para que cada alteração futura possa apontar para um deles. */
const withUniqueIds = <T extends z.ZodType<{ id: string }>>(item: T, max: number) =>
  z
    .array(item)
    .max(max)
    .refine((items) => new Set(items.map((entry) => entry.id)).size === items.length, {
      message: 'Os identificadores precisam ser únicos',
    });

export const resumeExperienceSchema = z.object({
  id: itemId,
  company: shortText.nullable(),
  role: shortText,
  location: shortText.nullable(),
  startDate: partialDate.nullable(),
  endDate: partialDate.nullable(),
  isCurrent: z.boolean(),
  highlights,
  technologies: skillList(RESUME_LIMITS.technologies),
});

export const resumeProjectSchema = z.object({
  id: itemId,
  name: shortText,
  description: longText.nullable(),
  url: url.nullable(),
  highlights,
  technologies: skillList(RESUME_LIMITS.technologies),
});

export const resumeEducationSchema = z.object({
  id: itemId,
  institution: shortText,
  degree: shortText.nullable(),
  field: shortText.nullable(),
  startDate: partialDate.nullable(),
  endDate: partialDate.nullable(),
});

export const resumeCertificationSchema = z.object({
  id: itemId,
  name: shortText,
  issuer: shortText.nullable(),
  date: partialDate.nullable(),
});

/**
 * Currículo estruturado. A versão base confirmada é a fonte da verdade
 * para todas as análises e ajustes.
 */
export const resumeContentSchema = z.object({
  basics: z.object({
    name: shortText.nullable(),
    headline: shortText.nullable(),
    email: shortText.nullable(),
    phone: shortText.nullable(),
    location: shortText.nullable(),
    links: z.array(z.object({ label: shortText, url })).max(RESUME_LIMITS.links),
  }),
  summary: longText.nullable(),
  skills: skillList(RESUME_LIMITS.skills),
  experiences: withUniqueIds(resumeExperienceSchema, RESUME_LIMITS.experiences),
  projects: withUniqueIds(resumeProjectSchema, RESUME_LIMITS.projects),
  education: withUniqueIds(resumeEducationSchema, RESUME_LIMITS.education),
  certifications: withUniqueIds(resumeCertificationSchema, RESUME_LIMITS.certifications),
  languages: z
    .array(z.object({ name: shortText, level: shortText.nullable() }))
    .max(RESUME_LIMITS.languages),
});
export type ResumeContent = z.infer<typeof resumeContentSchema>;

export const resumeKindSchema = z.enum(['BASE', 'TAILORED']);
export const resumeStatusSchema = z.enum(['DRAFT', 'CONFIRMED']);
export const aiTaskStatusSchema = z.enum(['PENDING', 'COMPLETED', 'FAILED']);

export const resumeUploadSchema = z.object({
  id: z.uuid(),
  fileName: z.string(),
  status: aiTaskStatusSchema,
  /** Código do motivo quando `status` é FAILED. */
  failureReason: z.string().nullable(),
  /** Rascunho gerado a partir deste upload. */
  resumeVersionId: z.uuid().nullable(),
  createdAt: z.iso.datetime(),
});
export type ResumeUpload = z.infer<typeof resumeUploadSchema>;

export const resumeVersionSummarySchema = z.object({
  id: z.uuid(),
  version: z.number().int(),
  kind: resumeKindSchema,
  status: resumeStatusSchema,
  parentId: z.uuid().nullable(),
  jobId: z.uuid().nullable(),
  confirmedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type ResumeVersionSummary = z.infer<typeof resumeVersionSummarySchema>;

export const resumeVersionSchema = resumeVersionSummarySchema.extend({
  content: resumeContentSchema,
});
export type ResumeVersion = z.infer<typeof resumeVersionSchema>;

export const updateResumeContentSchema = z.object({ content: resumeContentSchema });
export type UpdateResumeContentInput = z.infer<typeof updateResumeContentSchema>;

export const RESUME_UPLOAD_MAX_BYTES = 5 * 1024 * 1024;
