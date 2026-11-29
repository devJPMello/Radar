import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { AdminGuard } from '../auth/admin-only';
import { QUEUES } from '../queue/queue.module';
import { GithubAdapter } from './github/github.adapter';
import { GithubClient } from './github/github.client';
import { ManualAdapter } from './manual/manual.adapter';
import { RemotiveAdapter } from './remotive/remotive.adapter';
import { SourceHttpClient } from './source-http.client';
import { SourceRegistry } from './source-registry';
import { SourcesController } from './sources.controller';
import { SourcesService } from './sources.service';

@Module({
  imports: [BullModule.registerQueue({ name: QUEUES.sourceCollection })],
  controllers: [SourcesController],
  providers: [
    SourceHttpClient,
    GithubClient,
    GithubAdapter,
    RemotiveAdapter,
    ManualAdapter,
    SourceRegistry,
    SourcesService,
    AdminGuard,
  ],
  exports: [SourceRegistry, SourcesService, GithubClient],
})
export class SourcesModule {}
