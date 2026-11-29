import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';

import { toSafeError } from '../../common/errors/safe-error';
import { type JobStep, PipelineQueue } from '../../pipeline/pipeline.queue';
import { toJobFailure } from '../../queue/job-failure';
import { QUEUES } from '../../queue/queue.module';
import { JobEmbeddingService } from './job-embedding.service';

/** Etapa 4. Sem embedding o match continua valendo, com nota neutra de semelhança. */
@Processor(QUEUES.jobEmbedding, { concurrency: 2 })
export class JobEmbeddingProcessor extends WorkerHost {
  private readonly logger = new Logger(JobEmbeddingProcessor.name);

  constructor(
    private readonly embeddings: JobEmbeddingService,
    private readonly pipeline: PipelineQueue,
  ) {
    super();
  }

  async process(job: Job<JobStep>): Promise<void> {
    const { jobId } = job.data;
    try {
      if (await this.embeddings.embed(jobId)) await this.pipeline.enqueueMatching({ jobId });
    } catch (cause) {
      const failure = toJobFailure(cause, job);
      this.logger.warn(
        { jobId, code: failure.code, willRetry: failure.willRetry, error: toSafeError(cause) },
        'Falha ao gerar o embedding da vaga',
      );
      throw failure.error;
    }
  }

  @OnWorkerEvent('error')
  onWorkerError(error: Error): void {
    this.logger.error({ error: toSafeError(error) }, 'Erro no worker');
  }
}
