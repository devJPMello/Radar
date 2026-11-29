import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';

import { toSafeError } from '../../common/errors/safe-error';
import { toJobFailure } from '../../queue/job-failure';
import { QUEUES } from '../../queue/queue.module';
import { ResumeExtractionService } from './resume-extraction.service';

export interface ResumeExtractionJob {
  uploadId: string;
}

@Processor(QUEUES.resumeExtraction)
export class ResumeExtractionProcessor extends WorkerHost {
  private readonly logger = new Logger(ResumeExtractionProcessor.name);

  constructor(private readonly extraction: ResumeExtractionService) {
    super();
  }

  async process(job: Job<ResumeExtractionJob>): Promise<void> {
    const { uploadId } = job.data;
    try {
      await this.extraction.extract(uploadId);
    } catch (cause) {
      const failure = toJobFailure(cause, job);
      this.logger.warn(
        {
          uploadId,
          code: failure.code,
          willRetry: failure.willRetry,
          error: toSafeError(cause),
        },
        'Falha na leitura do currículo',
      );
      if (!failure.willRetry) await this.extraction.markFailed(uploadId, failure.code);
      throw failure.error;
    }
  }

  @OnWorkerEvent('error')
  onWorkerError(error: Error): void {
    this.logger.error({ error: toSafeError(error) }, 'Erro no worker');
  }
}
