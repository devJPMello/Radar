import { HttpStatus, Logger } from '@nestjs/common';

import type { AiService } from '../ai/ai.service';
import { ApiException } from '../common/errors/api.exception';
import { toSafeError } from '../common/errors/safe-error';

export function assertAiAvailable(ai: AiService): void {
  if (ai.isConfigured) return;
  throw new ApiException(
    HttpStatus.SERVICE_UNAVAILABLE,
    'AI_NOT_CONFIGURED',
    'Nenhum provedor de IA configurado',
  );
}

/** Enfileira ou marca a tarefa como falha, para ninguém esperar por algo perdido. */
export async function enqueueOrFail(
  logger: Logger,
  enqueue: () => Promise<unknown>,
  markFailed: (code: string) => Promise<void>,
): Promise<void> {
  try {
    await enqueue();
  } catch (error) {
    logger.error({ error: toSafeError(error) }, 'Falha ao enfileirar pedido de IA');
    await markFailed('QUEUE_UNAVAILABLE');
    throw new ApiException(
      HttpStatus.SERVICE_UNAVAILABLE,
      'QUEUE_UNAVAILABLE',
      'Não foi possível processar agora. Tente novamente',
    );
  }
}
