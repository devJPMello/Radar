import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { AiModule } from '../ai/ai.module';
import { PipelineQueueModule } from '../pipeline/pipeline-queue.module';
import { ProfileEmbeddingQueueModule } from '../profiles/embedding/profile-embedding-queue.module';
import { QUEUES } from '../queue/queue.module';
import { ResumeExtractionProcessor } from './extraction/resume-extraction.processor';
import { ResumeExtractionService } from './extraction/resume-extraction.service';
import { ResumeUploadsService } from './resume-uploads.service';
import { ResumeVersionsService } from './resume-versions.service';
import { ResumesController } from './resumes.controller';

@Module({
  imports: [
    AiModule,
    ProfileEmbeddingQueueModule,
    PipelineQueueModule,
    BullModule.registerQueue({ name: QUEUES.resumeExtraction }),
  ],
  controllers: [ResumesController],
  providers: [
    ResumeUploadsService,
    ResumeVersionsService,
    ResumeExtractionService,
    ResumeExtractionProcessor,
  ],
  exports: [ResumeVersionsService],
})
export class ResumesModule {}
