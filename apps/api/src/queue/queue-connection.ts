import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';

import { toSafeError } from '../common/errors/safe-error';
import type { Env } from '../config/env';

/**
 * Uma conexão só para todas as filas. Sem isto, cada fila e cada worker abre as
 * próprias, e planos pequenos de Redis limitam quantas podem existir. Os workers
 * ainda criam uma cópia cada um para esperar por jobs, o que o BullMQ exige.
 */
@Injectable()
export class QueueConnection implements OnApplicationShutdown {
  readonly client: Redis;

  constructor(config: ConfigService<Env, true>) {
    const logger = new Logger(QueueConnection.name);
    this.client = new Redis(config.get('REDIS_URL', { infer: true }), {
      // Exigido pelo BullMQ nas conexões usadas por workers.
      maxRetriesPerRequest: null,
    });
    this.client.on('error', (error) => {
      logger.error({ error: toSafeError(error) }, 'Falha na conexão com o Redis');
    });
    // Cada fila e cada worker escuta os eventos da mesma conexão.
    this.client.setMaxListeners(0);
  }

  async onApplicationShutdown(): Promise<void> {
    // O BullMQ não fecha uma conexão que não foi ele que abriu.
    await this.client.quit().catch(() => this.client.disconnect());
  }
}
