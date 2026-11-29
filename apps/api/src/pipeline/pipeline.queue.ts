import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';

import { toSafeError } from '../common/errors/safe-error';
import { QUEUES } from '../queue/queue.module';

/** Etapas 3 a 5: o trabalho sobre uma vaga. */
export interface JobStep {
  jobId: string;
}

/** Recalcular uma vaga para todos, ou todas as vagas para uma pessoa. */
export type MatchingJob = { jobId: string } | { userId: string };

/** Porta de entrada das etapas de análise e matching. */
@Injectable()
export class PipelineQueue {
  private readonly logger = new Logger(PipelineQueue.name);

  constructor(
    @InjectQueue(QUEUES.jobExtraction) private readonly extraction: Queue<JobStep>,
    @InjectQueue(QUEUES.jobEmbedding) private readonly embedding: Queue<JobStep>,
    @InjectQueue(QUEUES.matching) private readonly matching: Queue<MatchingJob>,
  ) {}

  /**
   * Enquanto houver um job pendente para o mesmo texto, pedidos repetidos são
   * ignorados: a mesma vaga não é enviada duas vezes à IA.
   */
  async enqueueExtraction(jobId: string, contentHash: string): Promise<void> {
    await this.extraction.add(
      'extract',
      { jobId },
      { deduplication: { id: `${jobId}-${contentHash}` } },
    );
  }

  async enqueueEmbedding(jobId: string, contentHash: string): Promise<void> {
    await this.embedding.add(
      'embed',
      { jobId },
      { deduplication: { id: `${jobId}-${contentHash}` } },
    );
  }

  async enqueueMatching(job: MatchingJob): Promise<void> {
    await this.matching.add('match', job);
  }

  /**
   * Para ações do usuário, que não podem falhar por causa da fila: o recálculo é
   * derivado e a varredura periódica o recupera.
   */
  async requestMatching(job: MatchingJob): Promise<void> {
    try {
      await this.enqueueMatching(job);
    } catch (error) {
      this.logger.error({ ...job, error: toSafeError(error) }, 'Falha ao enfileirar matching');
    }
  }
}
