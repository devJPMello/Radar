import { JOB_LIMITS } from '@radar/shared';
import { z } from 'zod';

import type { Prisma } from '../generated/prisma/client';
import type { SourceType } from '../generated/prisma/enums';

/** Formato único de uma vaga, qualquer que seja a fonte. */
export const normalizedJobSchema = z.object({
  title: z.string().trim().min(1).max(JOB_LIMITS.title),
  company: z.string().trim().min(1).max(JOB_LIMITS.company).nullable(),
  /** Markdown, sem HTML. */
  description: z.string().trim().min(1).max(JOB_LIMITS.description),
  url: z.url({ protocol: /^https?$/ }),
  location: z.string().trim().min(1).max(JOB_LIMITS.location).nullable(),
  tags: z.array(z.string().min(1).max(JOB_LIMITS.tag)).max(JOB_LIMITS.tags),
  publishedAt: z.iso.datetime(),
});
export type NormalizedJob = z.infer<typeof normalizedJobSchema>;

/** Uma publicação como veio da fonte. */
export interface RawPosting {
  externalId: string;
  url: string;
  publishedAt: Date;
  closed: boolean;
  /** Falso quando só interessa atualizar uma publicação já conhecida. */
  creatable: boolean;
  /** Apenas os campos usados na normalização, sem dados de quem publicou. */
  payload: Prisma.InputJsonObject;
}

export interface CollectionContext {
  config: unknown;
  /** O que o adapter devolveu na coleta anterior. */
  cursor: unknown;
  now: Date;
}

export interface CollectionResult {
  postings: RawPosting[];
  cursor: Prisma.InputJsonValue | null;
  /** Itens fora do formato esperado, ignorados. */
  invalid: number;
}

/** Toda fonte é um adapter: sabe converter o que ela mesma guardou no formato único. */
export interface SourceAdapter {
  readonly type: SourceType;
  normalize(payload: unknown): NormalizedJob;
}

/** Fontes que o Radar consulta sozinho. */
export interface CollectableAdapter extends SourceAdapter {
  /** Teto imposto pela fonte, contando novas tentativas e disparos manuais. */
  readonly maxRunsPerDay?: number;
  /** Para fontes que só listam vagas abertas: fecha as ausentes há tantos dias. */
  readonly staleAfterDays?: number;
  collect(context: CollectionContext): Promise<CollectionResult>;
}

export function isCollectable(adapter: SourceAdapter): adapter is CollectableAdapter {
  return 'collect' in adapter;
}
