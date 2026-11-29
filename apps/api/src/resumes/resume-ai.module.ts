import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { AiModule } from '../ai/ai.module';
import { QUEUES } from '../queue/queue.module';
import { ResumeAnalysisProcessor, ResumeTailoringProcessor } from './ai-task.processor';
import { ResumeAnalysisService } from './analysis/resume-analysis.service';
import { CoverLetterService } from './cover-letter/cover-letter.service';
import { JobResumeController } from './job-resume.controller';
import { ResumeContextService } from './resume-context.service';
import { ResumesModule } from './resumes.module';
import { TailoringService } from './tailoring/tailoring.service';
import { TailoringsController } from './tailoring/tailorings.controller';

/** O que a IA faz com o currículo diante de uma vaga. */
@Module({
  imports: [
    AiModule,
    ResumesModule,
    BullModule.registerQueue({ name: QUEUES.resumeAnalysis }, { name: QUEUES.resumeTailoring }),
  ],
  controllers: [JobResumeController, TailoringsController],
  providers: [
    ResumeContextService,
    ResumeAnalysisService,
    ResumeAnalysisProcessor,
    TailoringService,
    ResumeTailoringProcessor,
    CoverLetterService,
  ],
})
export class ResumeAiModule {}
