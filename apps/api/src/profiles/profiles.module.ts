import { Module } from '@nestjs/common';

import { AiModule } from '../ai/ai.module';
import { PipelineQueueModule } from '../pipeline/pipeline-queue.module';
import { ResumesModule } from '../resumes/resumes.module';
import { ProfileEmbeddingQueueModule } from './embedding/profile-embedding-queue.module';
import { ProfileEmbeddingProcessor } from './embedding/profile-embedding.processor';
import { ProfileEmbeddingService } from './embedding/profile-embedding.service';
import { ProfilesController } from './profiles.controller';
import { ProfilesService } from './profiles.service';

@Module({
  imports: [AiModule, ResumesModule, ProfileEmbeddingQueueModule, PipelineQueueModule],
  controllers: [ProfilesController],
  providers: [ProfilesService, ProfileEmbeddingService, ProfileEmbeddingProcessor],
})
export class ProfilesModule {}
