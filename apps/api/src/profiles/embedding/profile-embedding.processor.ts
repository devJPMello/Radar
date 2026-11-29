import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';

import { toSafeError } from '../../common/errors/safe-error';
import { PipelineQueue } from '../../pipeline/pipeline.queue';
import { toJobFailure } from '../../queue/job-failure';
import { QUEUES } from '../../queue/queue.module';
import type { ProfileEmbeddingJob } from './profile-embedding.queue';
import { ProfileEmbeddingService } from './profile-embedding.service';

@Processor(QUEUES.profileEmbedding)
export class ProfileEmbeddingProcessor extends WorkerHost {
  private readonly logger = new Logger(ProfileEmbeddingProcessor.name);

  constructor(
    private readonly embeddings: ProfileEmbeddingService,
    private readonly pipeline: PipelineQueue,
  ) {
    super();
  }

  async process(job: Job<ProfileEmbeddingJob>): Promise<void> {
    const { userId } = job.data;
    try {
      await this.embeddings.refresh(userId);
      await this.pipeline.enqueueMatching({ userId });
    } catch (cause) {
      const failure = toJobFailure(cause, job);
      this.logger.warn(
        { userId, code: failure.code, willRetry: failure.willRetry, error: toSafeError(cause) },
        'Falha ao gerar o embedding do perfil',
      );
      throw failure.error;
    }
  }

  @OnWorkerEvent('error')
  onWorkerError(error: Error): void {
    this.logger.error({ error: toSafeError(error) }, 'Erro no worker');
  }
}
