import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { AiModule } from '../ai/ai.module';
import { QUEUES } from '../queue/queue.module';
import { PipelineQueueModule } from './pipeline-queue.module';
import { PipelineSweepProcessor } from './pipeline-sweep.processor';
import { PipelineSweepService } from './pipeline-sweep.service';

@Module({
  imports: [
    AiModule,
    PipelineQueueModule,
    BullModule.registerQueue({ name: QUEUES.pipelineSweep }),
  ],
  providers: [PipelineSweepService, PipelineSweepProcessor],
})
export class PipelineSweepModule {}
