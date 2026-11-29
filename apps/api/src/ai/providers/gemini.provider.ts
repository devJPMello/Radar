import { GoogleGenAI } from '@google/genai';

import {
  type AiProvider,
  EMBEDDING_DIMENSIONS,
  type EmbeddingResponse,
  type JsonRequest,
  type JsonResponse,
} from '../ai-provider';

export const GEMINI_DEFAULT_MODELS = {
  text: 'gemini-3.5-flash-lite',
  embedding: 'gemini-embedding-2',
} as const;

const TIMEOUT_MS = 90_000;
const CHARS_PER_TOKEN = 4;

export class GeminiProvider implements AiProvider {
  readonly name = 'gemini';
  readonly isConfigured = true;
  private readonly client: GoogleGenAI;

  constructor(
    apiKey: string,
    readonly textModel: string = GEMINI_DEFAULT_MODELS.text,
    readonly embeddingModel: string = GEMINI_DEFAULT_MODELS.embedding,
  ) {
    this.client = new GoogleGenAI({ apiKey, httpOptions: { timeout: TIMEOUT_MS } });
  }

  async generateJson({ system, prompt, jsonSchema }: JsonRequest): Promise<JsonResponse> {
    const response = await this.client.models.generateContent({
      model: this.textModel,
      contents: prompt,
      config: {
        systemInstruction: system,
        responseMimeType: 'application/json',
        responseJsonSchema: jsonSchema,
      },
    });

    const usage = response.usageMetadata;
    return {
      text: response.text ?? '',
      usage: {
        inputTokens: usage?.promptTokenCount ?? 0,
        // Tokens de raciocínio também são cobrados como saída.
        outputTokens: (usage?.candidatesTokenCount ?? 0) + (usage?.thoughtsTokenCount ?? 0),
      },
    };
  }

  async embed(text: string): Promise<EmbeddingResponse> {
    const response = await this.client.models.embedContent({
      model: this.embeddingModel,
      contents: text,
      config: { outputDimensionality: EMBEDDING_DIMENSIONS },
    });
    const embedding = response.embeddings?.[0];

    return {
      vector: embedding?.values ?? [],
      usage: {
        // A API do Gemini não informa os tokens do embedding; estimamos pelo tamanho.
        inputTokens: embedding?.statistics?.tokenCount ?? Math.ceil(text.length / CHARS_PER_TOKEN),
        outputTokens: 0,
      },
    };
  }
}
