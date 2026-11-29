import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { DelayedError, type Job } from 'bullmq';

import { toSafeError } from '../common/errors/safe-error';
import { toJobFailure } from '../queue/job-failure';
import { QUEUES } from '../queue/queue.module';
import { RateLimitedError } from '../sources/source.errors';
import { CollectionService } from './collection.service';
import type { CollectionJob } from './ingestion.queues';

const MIN_WAIT_MS = 60_000;

@Processor(QUEUES.sourceCollection)
export class CollectionProcessor extends WorkerHost {
  private readonly logger = new Logger(CollectionProcessor.name);

  constructor(private readonly collection: CollectionService) {
    super();
  }

  async process(job: Job<CollectionJob>, token?: string): Promise<void> {
    try {
      await this.collection.collect(job.data.sourceId);
    } catch (cause) {
      if (cause instanceof RateLimitedError) {
        // Adia o próprio job até a cota voltar, sem gastar uma tentativa.
        const retryAt = Math.max(cause.retryAt.getTime(), Date.now() + MIN_WAIT_MS);
        await job.moveToDelayed(retryAt, token);
        throw new DelayedError();
      }
      throw toJobFailure(cause, job).error;
    }
  }

  @OnWorkerEvent('error')
  onWorkerError(error: Error): void {
    this.logger.error({ error: toSafeError(error) }, 'Erro no worker');
  }
}
