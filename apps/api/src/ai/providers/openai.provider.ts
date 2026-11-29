import OpenAI from 'openai';

import {
  type AiProvider,
  EMBEDDING_DIMENSIONS,
  type EmbeddingResponse,
  type JsonRequest,
  type JsonResponse,
} from '../ai-provider';

export const OPENAI_DEFAULT_MODELS = {
  text: 'gpt-6-luna',
  embedding: 'text-embedding-3-small',
} as const;

const TIMEOUT_MS = 90_000;

export class OpenAiProvider implements AiProvider {
  readonly name = 'openai';
  readonly isConfigured = true;
  private readonly client: OpenAI;

  constructor(
    apiKey: string,
    readonly textModel: string = OPENAI_DEFAULT_MODELS.text,
    readonly embeddingModel: string = OPENAI_DEFAULT_MODELS.embedding,
  ) {
    // Sem novas tentativas no SDK: quem decide é a fila, e cada chamada é contabilizada.
    this.client = new OpenAI({ apiKey, maxRetries: 0, timeout: TIMEOUT_MS });
  }

  async generateJson({
    system,
    prompt,
    schemaName,
    jsonSchema,
  }: JsonRequest): Promise<JsonResponse> {
    const response = await this.client.responses.create({
      model: this.textModel,
      instructions: system,
      input: prompt,
      // Não guardar a requisição no provedor: ela contém dados pessoais.
      store: false,
      text: {
        format: { type: 'json_schema', name: schemaName, schema: jsonSchema, strict: true },
      },
    });

    return {
      text: response.output_text,
      usage: {
        inputTokens: response.usage?.input_tokens ?? 0,
        outputTokens: response.usage?.output_tokens ?? 0,
      },
    };
  }

  async embed(text: string): Promise<EmbeddingResponse> {
    const response = await this.client.embeddings.create({
      model: this.embeddingModel,
      input: text,
      dimensions: EMBEDDING_DIMENSIONS,
      encoding_format: 'float',
    });

    return {
      vector: response.data[0]?.embedding ?? [],
      usage: { inputTokens: response.usage.prompt_tokens, outputTokens: 0 },
    };
  }
}
