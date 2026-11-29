import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';

import { toSafeError } from '../../common/errors/safe-error';
import { QUEUES } from '../../queue/queue.module';

export interface ProfileEmbeddingJob {
  userId: string;
}

/** Quem altera o currículo ou as preferências pede o recálculo por aqui. */
@Injectable()
export class ProfileEmbeddingQueue {
  private readonly logger = new Logger(ProfileEmbeddingQueue.name);

  constructor(
    @InjectQueue(QUEUES.profileEmbedding) private readonly queue: Queue<ProfileEmbeddingJob>,
  ) {}

  /** Nunca falha a operação do usuário: o embedding é derivado e pode ser refeito. */
  async enqueue(userId: string): Promise<void> {
    try {
      await this.queue.add('embed', { userId });
    } catch (error) {
      this.logger.error({ userId, error: toSafeError(error) }, 'Falha ao enfileirar embedding');
    }
  }
}
