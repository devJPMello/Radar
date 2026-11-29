import {
  type AiProvider,
  EMBEDDING_DIMENSIONS,
  type EmbeddingResponse,
  type JsonRequest,
  type JsonResponse,
} from '../../src/ai/ai-provider';

const usage = { inputTokens: 100, outputTokens: 20 };

/** Provedor determinístico: os testes decidem o que a "IA" responde. */
export class FakeAiProvider implements AiProvider {
  readonly name = 'fake';
  readonly textModel = 'fake-text';
  readonly embeddingModel = 'fake-embedding';
  isConfigured = true;

  readonly jsonRequests: JsonRequest[] = [];
  readonly embeddedTexts: string[] = [];
  /** Respostas consumidas em ordem; a última se repete. */
  responses: unknown[] = [];
  /** Alternativa a `responses`: decide a resposta olhando o pedido. */
  respond?: (request: JsonRequest) => unknown;

  generateJson(request: JsonRequest): Promise<JsonResponse> {
    this.jsonRequests.push(request);
    const queued = this.responses.length > 1 ? this.responses.shift() : this.responses[0];
    const next: unknown = this.respond ? this.respond(request) : queued;
    if (next instanceof Error) return Promise.reject(next);

    const text = typeof next === 'string' ? next : JSON.stringify(next);
    return Promise.resolve({ text, usage });
  }

  embed(text: string): Promise<EmbeddingResponse> {
    this.embeddedTexts.push(text);
    const vector = Array.from({ length: EMBEDDING_DIMENSIONS }, (_, i) => (i === 0 ? 1 : 0));
    return Promise.resolve({ vector, usage: { inputTokens: 50, outputTokens: 0 } });
  }

  reset(): void {
    this.isConfigured = true;
    this.jsonRequests.length = 0;
    this.embeddedTexts.length = 0;
    this.responses = [];
    this.respond = undefined;
  }
}
