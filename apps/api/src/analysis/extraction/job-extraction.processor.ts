import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';

import { toSafeError } from '../../common/errors/safe-error';
import { type JobStep, PipelineQueue } from '../../pipeline/pipeline.queue';
import { PrismaService } from '../../prisma/prisma.service';
import { toJobFailure } from '../../queue/job-failure';
import { QUEUES } from '../../queue/queue.module';
import { JobExtractionService } from './job-extraction.service';

/** Etapa 3. Concorrência baixa por causa dos limites de taxa dos provedores. */
@Processor(QUEUES.jobExtraction, { concurrency: 2 })
export class JobExtractionProcessor extends WorkerHost {
  private readonly logger = new Logger(JobExtractionProcessor.name);

  constructor(
    private readonly extraction: JobExtractionService,
    private readonly pipeline: PipelineQueue,
    private readonly prisma: PrismaService,
  ) {
    super();
  }

  async process(job: Job<JobStep>): Promise<void> {
    const { jobId } = job.data;
    try {
      if (!(await this.extraction.extract(jobId))) return;

      const { contentHash } = await this.prisma.job.findUniqueOrThrow({
        where: { id: jobId },
        select: { contentHash: true },
      });
      // O match sai já; o embedding o refina em seguida.
      await this.pipeline.enqueueMatching({ jobId });
      await this.pipeline.enqueueEmbedding(jobId, contentHash);
    } catch (cause) {
      const failure = toJobFailure(cause, job);
      this.logger.warn(
        { jobId, code: failure.code, willRetry: failure.willRetry, error: toSafeError(cause) },
        'Falha na extração da vaga',
      );
      throw failure.error;
    }
  }

  @OnWorkerEvent('error')
  onWorkerError(error: Error): void {
    this.logger.error({ error: toSafeError(error) }, 'Erro no worker');
  }
}
