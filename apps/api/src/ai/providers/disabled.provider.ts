import { AiError } from '../ai.errors';
import type { AiProvider, EmbeddingResponse, JsonResponse } from '../ai-provider';

/** Usado sem chave de IA: a aplicação funciona e só os recursos de IA ficam indisponíveis. */
export class DisabledAiProvider implements AiProvider {
  readonly name = 'none';
  readonly textModel = 'none';
  readonly embeddingModel = 'none';
  readonly isConfigured = false;

  generateJson(): Promise<JsonResponse> {
    return Promise.reject(new AiError('AI_NOT_CONFIGURED'));
  }

  embed(): Promise<EmbeddingResponse> {
    return Promise.reject(new AiError('AI_NOT_CONFIGURED'));
  }
}
