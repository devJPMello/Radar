import { InjectQueue, OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job, Queue } from 'bullmq';

import { toSafeError } from '../common/errors/safe-error';
import { toJobFailure } from '../queue/job-failure';
import { QUEUES } from '../queue/queue.module';
import type { PipelineJob } from './ingestion.queues';
import { NormalizationService } from './normalization.service';

/** Etapa 1 do pipeline. */
@Processor(QUEUES.jobNormalization, { concurrency: 5 })
export class NormalizationProcessor extends WorkerHost {
  private readonly logger = new Logger(NormalizationProcessor.name);

  constructor(
    private readonly normalization: NormalizationService,
    @InjectQueue(QUEUES.jobDeduplication) private readonly deduplication: Queue<PipelineJob>,
  ) {
    super();
  }

  async process(job: Job<PipelineJob>): Promise<void> {
    try {
      if (await this.normalization.normalize(job.data.postingId)) {
        await this.deduplication.add('deduplicate', job.data);
      }
    } catch (cause) {
      const failure = toJobFailure(cause, job);
      this.logger.warn(
        { postingId: job.data.postingId, code: failure.code, error: toSafeError(cause) },
        'Falha na normalização',
      );
      throw failure.error;
    }
  }

  @OnWorkerEvent('error')
  onWorkerError(error: Error): void {
    this.logger.error({ error: toSafeError(error) }, 'Erro no worker');
  }
}
