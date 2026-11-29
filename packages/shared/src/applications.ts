import { z } from 'zod';

import { applicationStageSchema, closedReasonSchema } from './enums';
import { optionalText } from './strings';

export const APPLICATION_LIMITS = {
  notes: 10_000,
  recruiterName: 200,
  recruiterContact: 300,
} as const;

/** Dias parada em "aplicada" a partir dos quais se sugere um follow-up. */
export const FOLLOW_UP_AFTER_DAYS = 15;

export const applicationResumeSchema = z.object({
  id: z.uuid(),
  version: z.number().int(),
  kind: z.enum(['BASE', 'TAILORED']),
});

/** Um cartão do kanban. */
export const applicationCardSchema = z.object({
  id: z.uuid(),
  stage: applicationStageSchema,
  /** Ordem dentro da coluna. */
  position: z.number().int(),
  stageChangedAt: z.iso.datetime(),
  appliedAt: z.iso.datetime().nullable(),
  /** Próxima entrevista, entrega de teste etc. */
  nextStepAt: z.iso.datetime().nullable(),
  closedReason: closedReasonSchema.nullable(),
  /** Preenchido quando vale cobrar um retorno. */
  followUp: z.object({ daysWaiting: z.number().int() }).nullable(),
  /** Versão do currículo enviada. */
  resumeVersion: applicationResumeSchema.nullable(),
  job: z.object({
    id: z.uuid(),
    title: z.string(),
    company: z.string().nullable(),
    url: z.string(),
    closedAt: z.iso.datetime().nullable(),
  }),
});
export type ApplicationCard = z.infer<typeof applicationCardSchema>;

export const boardSchema = z.object({ items: z.array(applicationCardSchema) });
export type Board = z.infer<typeof boardSchema>;

export const applicationEventSchema = z.object({
  id: z.uuid(),
  /** Nulo na criação. */
  fromStage: applicationStageSchema.nullable(),
  toStage: applicationStageSchema,
  occurredAt: z.iso.datetime(),
});
export type ApplicationEvent = z.infer<typeof applicationEventSchema>;

export const applicationDetailSchema = applicationCardSchema.extend({
  notes: z.string().nullable(),
  recruiterName: z.string().nullable(),
  recruiterContact: z.string().nullable(),
  events: z.array(applicationEventSchema),
});
export type ApplicationDetail = z.infer<typeof applicationDetailSchema>;

export const moveApplicationSchema = z.object({
  stage: applicationStageSchema,
  /** Índice na coluna de destino. Além do fim significa "no fim". */
  position: z.number().int().min(0),
});
export type MoveApplicationInput = z.infer<typeof moveApplicationSchema>;

/** Só os campos enviados mudam. `null` apaga. */
export const updateApplicationSchema = z.strictObject({
  notes: optionalText(APPLICATION_LIMITS.notes).optional(),
  recruiterName: optionalText(APPLICATION_LIMITS.recruiterName).optional(),
  recruiterContact: optionalText(APPLICATION_LIMITS.recruiterContact).optional(),
  appliedAt: z.iso.datetime().nullable().optional(),
  nextStepAt: z.iso.datetime().nullable().optional(),
  /** Precisa ser uma versão confirmada do próprio usuário. */
  resumeVersionId: z.uuid().nullable().optional(),
  /** Só em candidaturas encerradas. */
  closedReason: closedReasonSchema.nullable().optional(),
});
export type UpdateApplicationInput = z.infer<typeof updateApplicationSchema>;
