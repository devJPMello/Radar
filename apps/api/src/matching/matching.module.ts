import { Module } from '@nestjs/common';

import { PipelineQueueModule } from '../pipeline/pipeline-queue.module';
import { FeedController } from './feed.controller';
import { FeedService } from './feed.service';
import { MatchingProcessor } from './matching.processor';
import { MatchingService } from './matching.service';

@Module({
  imports: [PipelineQueueModule],
  controllers: [FeedController],
  providers: [MatchingService, MatchingProcessor, FeedService],
})
export class MatchingModule {}
