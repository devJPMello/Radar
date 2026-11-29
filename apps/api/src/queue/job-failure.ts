import { type Job, UnrecoverableError } from 'bullmq';

export interface JobFailure {
  /** Código seguro para persistir e exibir. */
  code: string;
  /** Falso quando não haverá nova tentativa. */
  willRetry: boolean;
  /** Erro a lançar para a fila: carrega apenas o código. */
  error: Error;
}

/**
 * Decide o destino de um job que falhou. A fila guarda a mensagem do erro no Redis
 * e a mostra no painel, por isso o erro original nunca é repassado.
 */
export function toJobFailure(cause: unknown, job: Job): JobFailure {
  const code = (cause as { code?: unknown } | null)?.code;
  const safeCode =
    typeof code === 'string' && /^[A-Z0-9_]{1,50}$/.test(code) ? code : 'INTERNAL_ERROR';

  // Erros que se declaram definitivos não melhoram repetindo.
  const permanent = (cause as { retryable?: unknown } | null)?.retryable === false;
  const willRetry = !permanent && job.attemptsMade + 1 < (job.opts.attempts ?? 1);

  return {
    code: safeCode,
    willRetry,
    error: permanent ? new UnrecoverableError(safeCode) : new Error(safeCode),
  };
}
