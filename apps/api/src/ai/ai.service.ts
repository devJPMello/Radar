import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';

import type { Env } from '../config/env';
import type { AiOperation } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { AiError, toProviderError } from './ai.errors';
import { AI_PROVIDER, type AiProvider, EMBEDDING_DIMENSIONS, type TokenUsage } from './ai-provider';

/** Uma chamada e, se a resposta for inválida, mais uma. */
const MAX_ATTEMPTS = 2;

export interface StructuredRequest<T> {
  operation: AiOperation;
  userId?: string;
  schemaName: string;
  schema: z.ZodType<T>;
  system: string;
  prompt: string;
}

export interface AiResult<T> {
  data: T;
  provider: string;
  model: string;
}

type Parsed<T> = { ok: true; data: T } | { ok: false; problems: string };

/** Única porta para a IA: orçamento, registro de tokens e validação da resposta. */
@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(
    @Inject(AI_PROVIDER) private readonly provider: AiProvider,
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  get isConfigured(): boolean {
    return this.provider.isConfigured;
  }

  get embeddingModel(): string {
    return `${this.provider.name}:${this.provider.embeddingModel}`;
  }

  async generateStructured<T>(request: StructuredRequest<T>): Promise<AiResult<T>> {
    const { $schema: _, ...jsonSchema } = z.toJSONSchema(request.schema);
    const model = this.provider.textModel;

    return this.withValidation(request.operation, request.userId, model, async (previousError) => {
      const response = await this.provider.generateJson({
        system: request.system,
        prompt: previousError
          ? `${request.prompt}\n\nA resposta anterior foi rejeitada: ${previousError}`
          : request.prompt,
        schemaName: request.schemaName,
        jsonSchema,
      });
      return { usage: response.usage, parsed: parseJson(response.text, request.schema) };
    });
  }

  async embed(input: { userId?: string; text: string }): Promise<AiResult<number[]>> {
    const model = this.provider.embeddingModel;

    return this.withValidation('EMBEDDING', input.userId, model, async () => {
      const { vector, usage } = await this.provider.embed(input.text);
      const valid = vector.length === EMBEDDING_DIMENSIONS && vector.every(Number.isFinite);
      const parsed: Parsed<number[]> = valid
        ? { ok: true, data: vector }
        : { ok: false, problems: 'embedding com formato inesperado' };
      return { usage, parsed };
    });
  }

  private async withValidation<T>(
    operation: AiOperation,
    userId: string | undefined,
    model: string,
    call: (previousError?: string) => Promise<{ usage: TokenUsage; parsed: Parsed<T> }>,
  ): Promise<AiResult<T>> {
    if (!this.provider.isConfigured) throw new AiError('AI_NOT_CONFIGURED');
    let previousError: string | undefined;

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      await this.assertWithinDailyLimit();

      const { usage, parsed } = await call(previousError).catch((error: unknown) => {
        throw error instanceof AiError ? error : toProviderError(error);
      });

      await this.prisma.aiUsage.create({
        data: {
          userId,
          operation,
          provider: this.provider.name,
          model,
          ...usage,
          succeeded: parsed.ok,
        },
      });
      this.logger.log(
        { operation, model, attempt, ...usage, succeeded: parsed.ok },
        'Chamada de IA',
      );

      if (parsed.ok) return { data: parsed.data, provider: this.provider.name, model };
      previousError = parsed.problems;
    }

    throw new AiError('AI_INVALID_RESPONSE');
  }

  /** Ainda há tokens no limite de hoje? */
  async hasBudget(): Promise<boolean> {
    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);

    const { _sum } = await this.prisma.aiUsage.aggregate({
      where: { createdAt: { gte: startOfDay } },
      _sum: { inputTokens: true, outputTokens: true },
    });
    const used = (_sum.inputTokens ?? 0) + (_sum.outputTokens ?? 0);

    return used < this.config.get('AI_DAILY_TOKEN_LIMIT', { infer: true });
  }

  /** Limite flexível: chamadas já em andamento podem ultrapassá-lo um pouco. */
  private async assertWithinDailyLimit(): Promise<void> {
    if (!(await this.hasBudget())) throw new AiError('AI_DAILY_LIMIT_REACHED');
  }
}

/** Os problemas descritos citam apenas campos e regras, nunca o conteúdo recebido. */
function parseJson<T>(text: string, schema: z.ZodType<T>): Parsed<T> {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, problems: 'o texto não é um JSON válido' };
  }

  const result = schema.safeParse(json);
  if (result.success) return { ok: true, data: result.data };

  const problems = result.error.issues
    .slice(0, 10)
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    .join('; ');
  return { ok: false, problems };
}
