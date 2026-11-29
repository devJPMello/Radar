import { Module } from '@nestjs/common';

import { AiModule } from '../ai/ai.module';
import { PipelineQueueModule } from '../pipeline/pipeline-queue.module';
import { JobEmbeddingProcessor } from './embedding/job-embedding.processor';
import { JobEmbeddingService } from './embedding/job-embedding.service';
import { JobExtractionProcessor } from './extraction/job-extraction.processor';
import { JobExtractionService } from './extraction/job-extraction.service';

/** O que a IA faz com cada vaga: extração e embedding. */
@Module({
  imports: [AiModule, PipelineQueueModule],
  providers: [
    JobExtractionService,
    JobExtractionProcessor,
    JobEmbeddingService,
    JobEmbeddingProcessor,
  ],
})
export class AnalysisModule {}
