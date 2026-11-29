export type AiErrorCode =
  'AI_NOT_CONFIGURED' | 'AI_DAILY_LIMIT_REACHED' | 'AI_INVALID_RESPONSE' | 'AI_PROVIDER_ERROR';

/**
 * Erro das chamadas de IA. Não carrega a mensagem original do provedor,
 * que pode repetir trechos do que foi enviado.
 */
export class AiError extends Error {
  constructor(
    readonly code: AiErrorCode,
    /** Verdadeiro quando vale tentar de novo mais tarde (limite de taxa, instabilidade). */
    readonly retryable = false,
    readonly status?: number,
  ) {
    super(code);
    this.name = 'AiError';
  }
}

/** Converte a falha de um SDK em AiError, olhando apenas o status HTTP. */
export function toProviderError(error: unknown): AiError {
  const status = (error as { status?: unknown } | null)?.status;
  if (typeof status !== 'number') return new AiError('AI_PROVIDER_ERROR', true);

  const retryable = status === 408 || status === 429 || status >= 500;
  return new AiError('AI_PROVIDER_ERROR', retryable, status);
}
