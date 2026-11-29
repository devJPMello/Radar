import { z } from 'zod';

import {
  applicationStageSchema,
  contractTypeSchema,
  seniorityLevelSchema,
  workModelSchema,
} from './enums';
import { jobAlertSchema, jobAnalysisSchema, matchSchema } from './matching';
import { paginatedSchema, paginationQuerySchema } from './pagination';
import { aiTaskStatusSchema } from './resume';

export const JOB_LIMITS = {
  title: 300,
  company: 200,
  location: 200,
  description: 30_000,
  tag: 80,
  tags: 60,
  url: 1_000,
} as const;

const webUrl = z
  .url({ protocol: /^https?$/, error: 'Informe um endereço http ou https' })
  .max(JOB_LIMITS.url);

/**
 * Cadastro manual. Links de issues do GitHub são lidos pela API oficial; para os
 * demais sites o Radar não lê a página, então título e descrição são necessários.
 */
export const manualJobSchema = z.object({
  url: z.string().trim().pipe(webUrl),
  title: z.string().trim().min(3).max(JOB_LIMITS.title).optional(),
  company: z.string().trim().min(1).max(JOB_LIMITS.company).optional(),
  description: z.string().trim().min(50).max(JOB_LIMITS.description).optional(),
});
export type ManualJobInput = z.infer<typeof manualJobSchema>;

export const manualSubmissionSchema = z.object({
  id: z.uuid(),
  status: z.enum(['PENDING', 'COMPLETED']),
  /** Preenchido quando a vaga está pronta. */
  jobId: z.uuid().nullable(),
});
export type ManualSubmission = z.infer<typeof manualSubmissionSchema>;

/** Onde a vaga foi encontrada. A fonte é sempre exibida com o link original. */
export const jobSourceSchema = z.object({
  key: z.string(),
  name: z.string(),
  url: z.string(),
});

/** A candidatura da pessoa para a vaga, se houver. */
export const jobApplicationSchema = z.object({
  id: z.uuid(),
  stage: applicationStageSchema,
  appliedAt: z.iso.datetime().nullable(),
});
export type JobApplication = z.infer<typeof jobApplicationSchema>;

export const sourceOptionSchema = z.object({ key: z.string(), name: z.string() });
export type SourceOption = z.infer<typeof sourceOptionSchema>;

export const jobSummarySchema = z.object({
  id: z.uuid(),
  title: z.string(),
  company: z.string().nullable(),
  location: z.string().nullable(),
  url: z.string(),
  tags: z.array(z.string()),
  publishedAt: z.iso.datetime(),
  closedAt: z.iso.datetime().nullable(),
  sources: z.array(jobSourceSchema),
  /** Situação da leitura por IA. FAILED é "falha na análise". */
  analysisStatus: aiTaskStatusSchema,
  analysis: jobAnalysisSchema.nullable(),
  alerts: z.array(jobAlertSchema),
  application: jobApplicationSchema.nullable(),
  dismissed: z.boolean(),
});
export type JobSummary = z.infer<typeof jobSummarySchema>;

export const jobDetailSchema = jobSummarySchema.extend({
  /** Texto original, em Markdown. Não renderize HTML contido nele. */
  description: z.string(),
  /** Nulo enquanto não houver análise ou perfil. */
  match: matchSchema.nullable(),
});
export type JobDetail = z.infer<typeof jobDetailSchema>;

export const feedItemSchema = jobSummarySchema.extend({ match: matchSchema });
export type FeedItem = z.infer<typeof feedItemSchema>;

export const feedSchema = paginatedSchema(feedItemSchema).extend({
  /** Vagas que ainda não entraram no feed por falta de análise. */
  pendingAnalysis: z.number().int(),
});
export type Feed = z.infer<typeof feedSchema>;

const searchText = z.string().trim().min(1).max(100);
const sourceKey = z.string().trim().min(1).max(80);
/** Chaves booleanas de uma query string: "true" ou "false". */
const flag = z.stringbool().optional();

export const jobsQuerySchema = paginationQuerySchema.extend({
  /** Trecho do título ou da empresa. */
  q: searchText.optional(),
  source: sourceKey.optional(),
});
export type JobsQuery = z.infer<typeof jobsQuerySchema>;

/** Filtros rápidos do feed, aplicados sobre o que já passou pelas preferências. */
export const feedQuerySchema = jobsQuerySchema.extend({
  workModel: workModelSchema.optional(),
  level: seniorityLevelSchema.optional(),
  contractType: contractTypeSchema.optional(),
  withSalary: flag,
  /** Esconde vagas que exigem inglês. */
  noEnglish: flag,
  /** Esconde vagas antigas. */
  recent: flag,
  /** Esconde vagas "júnior só no título". */
  honestLevel: flag,
  /** Lista as descartadas em vez do feed. */
  dismissed: flag,
});
export type FeedQuery = z.infer<typeof feedQuerySchema>;
