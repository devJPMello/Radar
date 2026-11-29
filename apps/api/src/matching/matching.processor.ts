import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';

import { toSafeError } from '../common/errors/safe-error';
import type { MatchingJob } from '../pipeline/pipeline.queue';
import { toJobFailure } from '../queue/job-failure';
import { QUEUES } from '../queue/queue.module';
import { MatchingService } from './matching.service';

/** Concorrência 1: o último pedido sempre prevalece. */
@Processor(QUEUES.matching)
export class MatchingProcessor extends WorkerHost {
  private readonly logger = new Logger(MatchingProcessor.name);

  constructor(private readonly matching: MatchingService) {
    super();
  }

  async process(job: Job<MatchingJob>): Promise<void> {
    try {
      if ('jobId' in job.data) await this.matching.matchJob(job.data.jobId);
      else await this.matching.matchUser(job.data.userId);
    } catch (cause) {
      const failure = toJobFailure(cause, job);
      this.logger.warn(
        { ...job.data, code: failure.code, error: toSafeError(cause) },
        'Falha no matching',
      );
      throw failure.error;
    }
  }

  @OnWorkerEvent('error')
  onWorkerError(error: Error): void {
    this.logger.error({ error: toSafeError(error) }, 'Erro no worker');
  }
}
