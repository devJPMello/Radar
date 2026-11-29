import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';

import { toSafeError } from '../../common/errors/safe-error';
import { PipelineQueue } from '../../pipeline/pipeline.queue';
import { toJobFailure } from '../../queue/job-failure';
import { QUEUES } from '../../queue/queue.module';
import type { PipelineJob } from '../ingestion.queues';
import { DeduplicationService } from './deduplication.service';

/** Etapa 2 do pipeline. Se o passo seguinte não for enfileirado, a varredura o recupera. */
@Processor(QUEUES.jobDeduplication)
export class DeduplicationProcessor extends WorkerHost {
  private readonly logger = new Logger(DeduplicationProcessor.name);

  constructor(
    private readonly deduplication: DeduplicationService,
    private readonly pipeline: PipelineQueue,
  ) {
    super();
  }

  async process(job: Job<PipelineJob>): Promise<void> {
    const { postingId, runId } = job.data;
    try {
      const result = await this.deduplication.deduplicate(postingId, runId);
      if (result?.extractionStatus === 'PENDING') {
        await this.pipeline.enqueueExtraction(result.id, result.contentHash);
      } else if (result?.extractionStatus === 'COMPLETED') {
        // Vaga já analisada que ganhou um novo interessado.
        await this.pipeline.enqueueMatching({ jobId: result.id });
      }
    } catch (cause) {
      const failure = toJobFailure(cause, job);
      this.logger.warn(
        { postingId, code: failure.code, error: toSafeError(cause) },
        'Falha na deduplicação',
      );
      throw failure.error;
    }
  }

  @OnWorkerEvent('error')
  onWorkerError(error: Error): void {
    this.logger.error({ error: toSafeError(error) }, 'Erro no worker');
  }
}
