import { z } from 'zod';

export const sourceTypeSchema = z.enum(['GITHUB_ISSUES', 'REMOTIVE', 'MANUAL']);
export type SourceType = z.infer<typeof sourceTypeSchema>;

export const ingestionRunSchema = z.object({
  id: z.uuid(),
  status: z.enum(['RUNNING', 'SUCCEEDED', 'FAILED']),
  fetchedCount: z.number().int(),
  createdCount: z.number().int(),
  updatedCount: z.number().int(),
  /** Vagas novas na fonte que já existiam no Radar. */
  duplicateCount: z.number().int(),
  /** Código do erro. */
  errorMessage: z.string().nullable(),
  startedAt: z.iso.datetime(),
  finishedAt: z.iso.datetime().nullable(),
});
export type IngestionRun = z.infer<typeof ingestionRunSchema>;

export const sourceSchema = z.object({
  id: z.uuid(),
  key: z.string(),
  name: z.string(),
  type: sourceTypeSchema,
  enabled: z.boolean(),
  /** Nulo em fontes sem coleta automática. */
  intervalHours: z.number().nullable(),
  lastSuccessAt: z.iso.datetime().nullable(),
  lastRun: ingestionRunSchema.nullable(),
});
export type Source = z.infer<typeof sourceSchema>;

export const updateSourceSchema = z.object({ enabled: z.boolean() });
export type UpdateSourceInput = z.infer<typeof updateSourceSchema>;
