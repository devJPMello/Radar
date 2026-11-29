import { z } from 'zod';

import { applicationStageSchema } from './enums';

/** Degraus do processo. Entrevista e teste técnico contam juntos: a ordem varia. */
export const funnelStepSchema = z.enum(['SAVED', 'APPLIED', 'IN_PROCESS', 'OFFER']);
export type FunnelStep = z.infer<typeof funnelStepSchema>;

export const insightsSchema = z.object({
  applications: z.object({
    total: z.number().int(),
    byStage: z.array(z.object({ stage: applicationStageSchema, count: z.number().int() })),
    /** Quantas candidaturas chegaram a cada degrau. */
    funnel: z.array(z.object({ step: funnelStepSchema, count: z.number().int() })),
    /** Envios por semana (segunda-feira), incluindo as semanas sem nenhum. */
    weekly: z.array(z.object({ weekStart: z.iso.date(), count: z.number().int() })),
    /** Das enviadas, a fração que chegou a entrevista ou teste. Nulo sem envios. */
    advanceRate: z.number().min(0).max(1).nullable(),
    /** Mediana de dias entre o envio e a primeira entrevista ou teste. */
    medianDaysToAdvance: z.number().min(0).nullable(),
    awaitingFollowUp: z.number().int(),
  }),
  market: z.object({
    /** Vagas abertas e analisadas visíveis para a pessoa. */
    analyzedJobs: z.number().int(),
    juniorTitleJobs: z.number().int(),
    /** Das que dizem júnior no título, quantas pedem experiência demais. */
    juniorOnlyInTitle: z.number().int(),
    salaryNotInformed: z.number().int(),
    /** Tecnologias que mais faltam nas vagas do feed. */
    topMissingSkills: z.array(z.object({ skill: z.string(), count: z.number().int() })),
    /** Vagas no feed, base das contagens de tecnologias. */
    feedJobs: z.number().int(),
  }),
});
export type Insights = z.infer<typeof insightsSchema>;
