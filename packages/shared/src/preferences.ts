import { z } from 'zod';

import { contractTypeSchema, seniorityLevelSchema, workModelSchema } from './enums';
import { uniqueStrings } from './strings';

/** Níveis que um candidato pode buscar. SENIOR existe só para classificar vagas. */
export const targetLevelSchema = seniorityLevelSchema.extract(['INTERN', 'JUNIOR', 'MID']);
export type TargetLevel = z.infer<typeof targetLevelSchema>;

const unique = <T>(values: T[]): T[] => [...new Set(values)];

/** Uma lista vazia significa "tanto faz": nada é filtrado por aquele critério. */
export const preferencesSchema = z.object({
  stack: z.array(z.string().trim().min(1).max(40)).max(50).transform(uniqueStrings),
  levels: z.array(targetLevelSchema).max(10).transform(unique),
  workModels: z.array(workModelSchema).max(10).transform(unique),
  contractTypes: z.array(contractTypeSchema).max(10).transform(unique),
  acceptsEnglish: z.boolean(),
  /** Mínimo mensal em reais. */
  minSalary: z.number().int().min(0).max(1_000_000).nullable(),
});
export type Preferences = z.infer<typeof preferencesSchema>;

export const embeddingStatusSchema = z.enum([
  /** Falta o currículo base ou as preferências. */
  'MISSING_DATA',
  'PENDING',
  'READY',
  /** Nenhum provedor de IA configurado. */
  'UNAVAILABLE',
]);
export type EmbeddingStatus = z.infer<typeof embeddingStatusSchema>;

export const profileSchema = z.object({
  preferences: preferencesSchema.nullable(),
  baseResume: z.object({ id: z.uuid(), version: z.number().int() }).nullable(),
  embeddingStatus: embeddingStatusSchema,
});
export type Profile = z.infer<typeof profileSchema>;
