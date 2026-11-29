import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';

import { AgendaModule } from './agenda/agenda.module';
import { AnalysisModule } from './analysis/analysis.module';
import { ApplicationsModule } from './applications/applications.module';
import { AuthModule } from './auth/auth.module';
import { AllExceptionsFilter } from './common/errors/all-exceptions.filter';
import { loggerOptions } from './common/logging/logger-options';
import { configModuleOptions } from './config/config-module.options';
import type { Env } from './config/env';
import { HealthController } from './health/health.controller';
import { IngestionModule } from './ingestion/ingestion.module';
import { InsightsModule } from './insights/insights.module';
import { JobsModule } from './jobs/jobs.module';
import { MatchingModule } from './matching/matching.module';
import { ScoringModule } from './matching/scoring/scoring.module';
import { PipelineSweepModule } from './pipeline/pipeline-sweep.module';
import { PrismaModule } from './prisma/prisma.module';
import { ProfilesModule } from './profiles/profiles.module';
import { QueueDashboardModule } from './queue/dashboard/queue-dashboard.module';
import { QueueModule } from './queue/queue.module';
import { ResumeAiModule } from './resumes/resume-ai.module';
import { ResumesModule } from './resumes/resumes.module';
import { SourcesModule } from './sources/sources.module';

@Module({
  imports: [
    ConfigModule.forRoot(configModuleOptions),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        loggerOptions({
          LOG_LEVEL: config.get('LOG_LEVEL', { infer: true }),
          NODE_ENV: config.get('NODE_ENV', { infer: true }),
        }),
    }),
    PrismaModule,
    QueueModule,
    ScoringModule,
    AuthModule,
    ProfilesModule,
    ResumesModule,
    ResumeAiModule,
    SourcesModule,
    IngestionModule,
    JobsModule,
    AnalysisModule,
    MatchingModule,
    ApplicationsModule,
    AgendaModule,
    InsightsModule,
    PipelineSweepModule,
    QueueDashboardModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_FILTER, useClass: AllExceptionsFilter }],
})
export class AppModule {}
