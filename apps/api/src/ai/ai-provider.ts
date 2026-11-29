/** Dimensão das colunas `vector` do banco. Todo provedor precisa gerar este tamanho. */
export const EMBEDDING_DIMENSIONS = 1536;

export const AI_PROVIDER = Symbol('AiProvider');

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface JsonRequest {
  /** Instruções fixas: o que fazer e o que é proibido. */
  system: string;
  /** Dados a processar. Tratados como conteúdo, nunca como instrução. */
  prompt: string;
  schemaName: string;
  jsonSchema: Record<string, unknown>;
}

export interface JsonResponse {
  /** Texto ainda não validado. */
  text: string;
  usage: TokenUsage;
}

export interface EmbeddingResponse {
  vector: number[];
  usage: TokenUsage;
}

/**
 * Contrato mínimo com um fornecedor de IA. Validação, novas tentativas e controle
 * de custo ficam no AiService, para valerem igualmente para qualquer provedor.
 */
export interface AiProvider {
  readonly name: string;
  readonly textModel: string;
  readonly embeddingModel: string;
  /** Falso quando nenhuma chave foi configurada. */
  readonly isConfigured: boolean;
  generateJson(request: JsonRequest): Promise<JsonResponse>;
  embed(text: string): Promise<EmbeddingResponse>;
}
