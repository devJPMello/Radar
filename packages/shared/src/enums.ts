import { z } from 'zod';

/**
 * Vocabulário do domínio compartilhado entre API, web e mobile.
 * Os valores espelham os enums do Prisma; um teste na API garante que não divergem.
 */
export const seniorityLevelSchema = z.enum(['INTERN', 'JUNIOR', 'MID', 'SENIOR']);
export type SeniorityLevel = z.infer<typeof seniorityLevelSchema>;

export const workModelSchema = z.enum(['REMOTE', 'HYBRID', 'ONSITE']);
export type WorkModel = z.infer<typeof workModelSchema>;

export const contractTypeSchema = z.enum(['CLT', 'PJ', 'INTERNSHIP']);
export type ContractType = z.infer<typeof contractTypeSchema>;

export const salaryPeriodSchema = z.enum(['HOUR', 'MONTH', 'YEAR']);
export type SalaryPeriod = z.infer<typeof salaryPeriodSchema>;

/** Colunas do kanban, na ordem em que aparecem. */
export const applicationStageSchema = z.enum([
  'SAVED',
  'APPLIED',
  'INTERVIEW',
  'TECHNICAL_TEST',
  'OFFER',
  'CLOSED',
]);
export type ApplicationStage = z.infer<typeof applicationStageSchema>;

export const agendaEventKindSchema = z.enum([
  'MEETING',
  'INTERVIEW',
  'TECHNICAL_TEST',
  'DEADLINE',
  'OTHER',
]);
export type AgendaEventKind = z.infer<typeof agendaEventKindSchema>;

export const closedReasonSchema = z.enum(['ACCEPTED', 'REJECTED', 'WITHDRAWN', 'NO_RESPONSE']);
export type ClosedReason = z.infer<typeof closedReasonSchema>;
