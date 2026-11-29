import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { QUEUES } from '../queue/queue.module';
import { PipelineQueue } from './pipeline.queue';

/** Só os produtores, para qualquer módulo poder pedir trabalho sem criar ciclos. */
@Module({
  imports: [
    BullModule.registerQueue(
      { name: QUEUES.jobExtraction },
      { name: QUEUES.jobEmbedding },
      { name: QUEUES.matching },
    ),
  ],
  providers: [PipelineQueue],
  exports: [PipelineQueue],
})
export class PipelineQueueModule {}
