import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { PipelineQueueModule } from '../pipeline/pipeline-queue.module';
import { QUEUES } from '../queue/queue.module';
import { SourcesModule } from '../sources/sources.module';
import { JobsController } from './jobs.controller';
import { JobsService } from './jobs.service';
import { ManualJobsService } from './manual-jobs.service';

@Module({
  imports: [
    SourcesModule,
    PipelineQueueModule,
    BullModule.registerQueue({ name: QUEUES.jobNormalization }),
  ],
  controllers: [JobsController],
  providers: [JobsService, ManualJobsService],
})
export class JobsModule {}
