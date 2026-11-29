import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { PipelineQueueModule } from '../pipeline/pipeline-queue.module';
import { QUEUES } from '../queue/queue.module';
import { SourcesModule } from '../sources/sources.module';
import { CollectionProcessor } from './collection.processor';
import { CollectionService } from './collection.service';
import { DeduplicationProcessor } from './deduplication/deduplication.processor';
import { DeduplicationService } from './deduplication/deduplication.service';
import { NormalizationProcessor } from './normalization.processor';
import { NormalizationService } from './normalization.service';

/** Pipeline: coleta → normalização → deduplicação, cada etapa em sua fila. */
@Module({
  imports: [
    SourcesModule,
    PipelineQueueModule,
    BullModule.registerQueue(
      { name: QUEUES.sourceCollection },
      { name: QUEUES.jobNormalization },
      { name: QUEUES.jobDeduplication },
    ),
  ],
  providers: [
    CollectionService,
    CollectionProcessor,
    NormalizationService,
    NormalizationProcessor,
    DeduplicationService,
    DeduplicationProcessor,
  ],
})
export class IngestionModule {}
