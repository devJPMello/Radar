import { InjectQueue, OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Job, Queue } from 'bullmq';

import { toSafeError } from '../common/errors/safe-error';
import type { Env } from '../config/env';
import { toJobFailure } from '../queue/job-failure';
import { QUEUES } from '../queue/queue.module';
import { PipelineSweepService } from './pipeline-sweep.service';

const INTERVAL_MS = 15 * 60 * 1000;
const SCHEDULER_ID = 'pipeline-sweep';

@Processor(QUEUES.pipelineSweep)
export class PipelineSweepProcessor extends WorkerHost implements OnApplicationBootstrap {
  private readonly logger = new Logger(PipelineSweepProcessor.name);

  constructor(
    private readonly sweeper: PipelineSweepService,
    private readonly config: ConfigService<Env, true>,
    @InjectQueue(QUEUES.pipelineSweep) private readonly queue: Queue,
  ) {
    super();
  }

  async onApplicationBootstrap(): Promise<void> {
    try {
      if (!this.config.get('INGESTION_SCHEDULE_ENABLED', { infer: true })) {
        await this.queue.removeJobScheduler(SCHEDULER_ID);
        return;
      }
      await this.queue.upsertJobScheduler(SCHEDULER_ID, { every: INTERVAL_MS }, { name: 'sweep' });
      // Logo na subida, para uma chave de IA recém-configurada valer de imediato.
      await this.queue.add('sweep', {});
    } catch (error) {
      this.logger.error({ error: toSafeError(error) }, 'Não foi possível agendar a varredura');
    }
  }

  async process(job: Job): Promise<void> {
    try {
      await this.sweeper.sweep();
    } catch (cause) {
      this.logger.warn({ error: toSafeError(cause) }, 'Falha na varredura');
      throw toJobFailure(cause, job).error;
    }
  }

  @OnWorkerEvent('error')
  onWorkerError(error: Error): void {
    this.logger.error({ error: toSafeError(error) }, 'Erro no worker');
  }
}
