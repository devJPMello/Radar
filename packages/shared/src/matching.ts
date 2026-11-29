import { z } from 'zod';

import {
  contractTypeSchema,
  salaryPeriodSchema,
  seniorityLevelSchema,
  workModelSchema,
} from './enums';

export const jobAlertSchema = z.enum([
  /** O título diz júnior, mas a vaga pede anos de experiência demais. */
  'JUNIOR_ONLY_IN_TITLE',
  'SALARY_NOT_INFORMED',
  'OLD_POSTING',
]);
export type JobAlert = z.infer<typeof jobAlertSchema>;

/** Motivos que tiram uma vaga do feed, vindos das preferências. */
export const exclusionReasonSchema = z.enum([
  'ENGLISH_REQUIRED',
  'LEVEL_MISMATCH',
  'WORK_MODEL_MISMATCH',
  'CONTRACT_MISMATCH',
  'SALARY_BELOW_MINIMUM',
]);
export type ExclusionReason = z.infer<typeof exclusionReasonSchema>;

export const salarySchema = z.object({
  min: z.number().int().nullable(),
  max: z.number().int().nullable(),
  /** ISO 4217. */
  currency: z.string().nullable(),
  period: salaryPeriodSchema.nullable(),
});
export type Salary = z.infer<typeof salarySchema>;

/** O que a IA entendeu da vaga. `null` significa "o anúncio não diz". */
export const jobAnalysisSchema = z.object({
  /** Nível que os requisitos realmente pedem. */
  realLevel: seniorityLevelSchema.nullable(),
  /** Nível anunciado no título. */
  titleLevel: seniorityLevelSchema.nullable(),
  minYearsExperience: z.number().int().nullable(),
  stack: z.array(z.string()),
  requiredRequirements: z.array(z.string()),
  niceToHaveRequirements: z.array(z.string()),
  contractType: contractTypeSchema.nullable(),
  workModel: workModelSchema.nullable(),
  salary: salarySchema.nullable(),
  requiresEnglish: z.boolean().nullable(),
  /** Três linhas. */
  summary: z.string(),
});
export type JobAnalysis = z.infer<typeof jobAnalysisSchema>;

const componentScore = z.number().int().min(0).max(100).nullable();

export const matchSchema = z.object({
  score: z.number().int().min(0).max(100),
  /** Componentes. `null` quando falta dado, e então entram com um valor neutro. */
  stackScore: componentScore,
  levelScore: componentScore,
  similarityScore: componentScore,
  salaryScore: componentScore,
  /** Tecnologias da vaga que a pessoa tem. */
  matchedSkills: z.array(z.string()),
  /** Tecnologias da vaga que faltam. */
  missingSkills: z.array(z.string()),
  isEligible: z.boolean(),
  exclusionReasons: z.array(exclusionReasonSchema),
  computedAt: z.iso.datetime(),
});
export type Match = z.infer<typeof matchSchema>;
