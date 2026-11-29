import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { DefaultJobOptions } from 'bullmq';

import type { Env } from '../config/env';
import { QueueConnection } from './queue-connection';

export const QUEUES = {
  resumeExtraction: 'resume-extraction',
  resumeAnalysis: 'resume-analysis',
  resumeTailoring: 'resume-tailoring',
  profileEmbedding: 'profile-embedding',
  sourceCollection: 'source-collection',
  jobNormalization: 'job-normalization',
  jobDeduplication: 'job-deduplication',
  jobExtraction: 'job-extraction',
  jobEmbedding: 'job-embedding',
  matching: 'matching',
  pipelineSweep: 'pipeline-sweep',
} as const;

const DAY_IN_SECONDS = 24 * 60 * 60;

const defaultJobOptions: DefaultJobOptions = {
  attempts: 3,
  backoff: { type: 'exponential', delay: 5_000 },
  removeOnComplete: { age: DAY_IN_SECONDS, count: 500 },
  removeOnFail: { age: 7 * DAY_IN_SECONDS },
};

@Module({ providers: [QueueConnection], exports: [QueueConnection] })
class QueueConnectionModule {}

/** Conexão compartilhada das filas. Os dados dos jobs são apenas identificadores. */
@Module({
  imports: [
    BullModule.forRootAsync({
      imports: [QueueConnectionModule],
      inject: [QueueConnection, ConfigService],
      useFactory: (connection: QueueConnection, config: ConfigService<Env, true>) => ({
        connection: connection.client,
        prefix: config.get('QUEUE_PREFIX', { infer: true }),
        defaultJobOptions,
      }),
    }),
  ],
})
export class QueueModule {}
