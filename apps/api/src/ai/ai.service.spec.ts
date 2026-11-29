import type { ConfigService } from '@nestjs/config';
import { z } from 'zod';

import { FakeAiProvider } from '../../test/helpers/fake-ai.provider';
import type { Env } from '../config/env';
import type { PrismaService } from '../prisma/prisma.service';
import { AiError } from './ai.errors';
import { AiService } from './ai.service';

const schema = z.object({ answer: z.string() });
const request = {
  operation: 'RESUME_EXTRACTION' as const,
  userId: 'user-1',
  schemaName: 'test',
  schema,
  system: 'sistema',
  prompt: 'pergunta',
};

function setup({ usedTokens = 0, limit = 1_000 } = {}) {
  const provider = new FakeAiProvider();
  const aiUsage = {
    create: jest.fn().mockResolvedValue({}),
    aggregate: jest.fn().mockResolvedValue({ _sum: { inputTokens: usedTokens, outputTokens: 0 } }),
  };
  const service = new AiService(
    provider,
    { aiUsage } as unknown as PrismaService,
    { get: () => limit } as unknown as ConfigService<Env, true>,
  );
  return { provider, aiUsage, service };
}

describe('AiService', () => {
  it('valida a resposta e registra os tokens', async () => {
    const { provider, aiUsage, service } = setup();
    provider.responses = [{ answer: 'ok' }];

    await expect(service.generateStructured(request)).resolves.toEqual({
      data: { answer: 'ok' },
      provider: 'fake',
      model: 'fake-text',
    });
    expect(aiUsage.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'user-1',
        inputTokens: 100,
        outputTokens: 20,
        succeeded: true,
      }) as object,
    });
  });

  it('envia ao provedor um JSON Schema estrito', async () => {
    const { provider, service } = setup();
    provider.responses = [{ answer: 'ok' }];
    await service.generateStructured(request);

    expect(provider.jsonRequests[0]?.jsonSchema).toEqual({
      type: 'object',
      properties: { answer: { type: 'string' } },
      required: ['answer'],
      additionalProperties: false,
    });
  });

  it.each([
    ['não é JSON', 'desculpe, não consegui'],
    ['não segue o schema', { answer: 42 }],
  ])('tenta de novo uma vez quando a resposta %s', async (_name, invalid) => {
    const { provider, aiUsage, service } = setup();
    provider.responses = [invalid, { answer: 'ok' }];

    await expect(service.generateStructured(request)).resolves.toMatchObject({
      data: { answer: 'ok' },
    });
    expect(provider.jsonRequests).toHaveLength(2);
    expect(provider.jsonRequests[1]?.prompt).toContain('A resposta anterior foi rejeitada');
    // Respostas inválidas também custam tokens.
    expect(aiUsage.create).toHaveBeenCalledTimes(2);
  });

  it('desiste depois da segunda resposta inválida', async () => {
    const { provider, service } = setup();
    provider.responses = [{}];

    await expect(service.generateStructured(request)).rejects.toMatchObject({
      code: 'AI_INVALID_RESPONSE',
      retryable: false,
    });
    expect(provider.jsonRequests).toHaveLength(2);
  });

  it('não chama o provedor quando o limite diário foi atingido', async () => {
    const { provider, service } = setup({ usedTokens: 1_000, limit: 1_000 });

    await expect(service.generateStructured(request)).rejects.toMatchObject({
      code: 'AI_DAILY_LIMIT_REACHED',
    });
    expect(provider.jsonRequests).toHaveLength(0);
  });

  it.each([
    [429, true],
    [503, true],
    [400, false],
  ])('classifica o erro %i do provedor sem repassar a mensagem', async (status, retryable) => {
    const { provider, service } = setup();
    provider.responses = [Object.assign(new Error('eco do currículo'), { status })];

    const error = await service.generateStructured(request).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(AiError);
    expect(error).toMatchObject({ code: 'AI_PROVIDER_ERROR', retryable });
    expect((error as Error).message).not.toContain('currículo');
  });

  it('rejeita embeddings com dimensão errada', async () => {
    const { provider, service } = setup();
    jest.spyOn(provider, 'embed').mockResolvedValue({
      vector: [1, 2, 3],
      usage: { inputTokens: 1, outputTokens: 0 },
    });

    await expect(service.embed({ text: 'texto' })).rejects.toMatchObject({
      code: 'AI_INVALID_RESPONSE',
    });
  });

  it('falha de imediato sem provedor configurado', async () => {
    const { provider, aiUsage, service } = setup();
    provider.isConfigured = false;

    await expect(service.generateStructured(request)).rejects.toMatchObject({
      code: 'AI_NOT_CONFIGURED',
    });
    expect(aiUsage.aggregate).not.toHaveBeenCalled();
  });
});
