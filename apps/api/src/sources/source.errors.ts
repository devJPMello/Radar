export class SourceError extends Error {
  constructor(
    readonly code: 'SOURCE_UNAVAILABLE' | 'SOURCE_INVALID_RESPONSE' | 'SOURCE_NOT_FOUND',
    readonly retryable: boolean,
  ) {
    super(code);
    this.name = 'SourceError';
  }
}

/** A fonte pediu para esperar. Não conta como falha da coleta. */
export class RateLimitedError extends Error {
  readonly code = 'RATE_LIMITED';

  constructor(readonly retryAt: Date) {
    super('RATE_LIMITED');
    this.name = 'RateLimitedError';
  }
}
