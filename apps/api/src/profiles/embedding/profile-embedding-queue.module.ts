import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { QUEUES } from '../../queue/queue.module';
import { ProfileEmbeddingQueue } from './profile-embedding.queue';

/** Módulo próprio para currículos e perfil dependerem da fila sem dependência circular. */
@Module({
  imports: [BullModule.registerQueue({ name: QUEUES.profileEmbedding })],
  providers: [ProfileEmbeddingQueue],
  exports: [ProfileEmbeddingQueue],
})
export class ProfileEmbeddingQueueModule {}
