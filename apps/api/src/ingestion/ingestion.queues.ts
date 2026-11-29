import type { JobsOptions } from 'bullmq';

/** Os dados dos jobs são só identificadores: o conteúdo fica no banco. */
export interface CollectionJob {
  sourceId: string;
}

export interface PipelineJob {
  postingId: string;
  /** Coleta que originou o processamento, para contar duplicatas. */
  runId?: string;
}

/** Fontes instáveis costumam voltar em minutos: espera inicial maior. */
export const COLLECTION_JOB_OPTIONS: JobsOptions = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 60_000 },
};
