import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';

import { toSafeError } from '../common/errors/safe-error';
import { toJobFailure } from '../queue/job-failure';
import { QUEUES } from '../queue/queue.module';
import { type ResumeAnalysisJob, ResumeAnalysisService } from './analysis/resume-analysis.service';
import { type TailoringJob, TailoringService } from './tailoring/tailoring.service';

/** Executa o pedido e, esgotadas as tentativas, registra a falha para a tela. */
abstract class AiTaskProcessor<T> extends WorkerHost {
  private readonly logger = new Logger('AiTaskProcessor');

  protected abstract run(data: T): Promise<void>;
  protected abstract fail(data: T, code: string): Promise<void>;

  async process(job: Job<T>): Promise<void> {
    try {
      await this.run(job.data);
    } catch (cause) {
      const failure = toJobFailure(cause, job);
      this.logger.warn(
        {
          queue: job.queueName,
          ...job.data,
          code: failure.code,
          willRetry: failure.willRetry,
          error: toSafeError(cause),
        },
        'Falha em pedido de IA',
      );
      if (!failure.willRetry) await this.fail(job.data, failure.code);
      throw failure.error;
    }
  }

  @OnWorkerEvent('error')
  onWorkerError(error: Error): void {
    this.logger.error({ error: toSafeError(error) }, 'Erro no worker');
  }
}

@Processor(QUEUES.resumeAnalysis, { concurrency: 2 })
export class ResumeAnalysisProcessor extends AiTaskProcessor<ResumeAnalysisJob> {
  constructor(private readonly analyses: ResumeAnalysisService) {
    super();
  }

  protected run({ analysisId }: ResumeAnalysisJob): Promise<void> {
    return this.analyses.analyze(analysisId);
  }

  protected fail({ analysisId }: ResumeAnalysisJob, code: string): Promise<void> {
    return this.analyses.markFailed(analysisId, code);
  }
}

@Processor(QUEUES.resumeTailoring, { concurrency: 2 })
export class ResumeTailoringProcessor extends AiTaskProcessor<TailoringJob> {
  constructor(private readonly tailorings: TailoringService) {
    super();
  }

  protected run({ tailoringId }: TailoringJob): Promise<void> {
    return this.tailorings.tailor(tailoringId);
  }

  protected fail({ tailoringId }: TailoringJob, code: string): Promise<void> {
    return this.tailorings.markFailed(tailoringId, code);
  }
}
