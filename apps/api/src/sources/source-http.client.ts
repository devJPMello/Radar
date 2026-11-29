import { Injectable } from '@nestjs/common';

import { SourceError } from './source.errors';

const TIMEOUT_MS = 30_000;
const USER_AGENT = 'radar-job-aggregator';

/** Única saída HTTP para as fontes de vagas, para os testes poderem substituí-la. */
@Injectable()
export class SourceHttpClient {
  async get(url: string, headers: Record<string, string> = {}): Promise<Response> {
    try {
      return await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, ...headers },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      // Falha de rede ou tempo esgotado.
      throw new SourceError('SOURCE_UNAVAILABLE', true);
    }
  }
}

export async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new SourceError('SOURCE_INVALID_RESPONSE', true);
  }
}
