import type { Server } from 'node:http';
import type { Writable } from 'node:stream';

import { getQueueToken } from '@nestjs/bullmq';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { AuthResponse } from '@radar/shared';
import type { Queue } from 'bullmq';
import { PARAMS_PROVIDER_TOKEN } from 'nestjs-pino';
import request from 'supertest';

import { AI_PROVIDER } from '../../src/ai/ai-provider';
import { AppModule } from '../../src/app.module';
import { setupApp } from '../../src/app.setup';
import { loggerOptions } from '../../src/common/logging/logger-options';
import { PrismaService } from '../../src/prisma/prisma.service';
import { QUEUES } from '../../src/queue/queue.module';
import { SourceHttpClient } from '../../src/sources/source-http.client';
import { SourcesService } from '../../src/sources/sources.service';
import { FakeAiProvider } from './fake-ai.provider';
import { FakeSourceHttp } from './fake-source-http';

export interface TestApp {
  app: INestApplication<Server>;
  ai: FakeAiProvider;
  sources: FakeSourceHttp;
  prisma: PrismaService;
  http: () => ReturnType<typeof request>;
  reset: () => Promise<void>;
  close: () => Promise<void>;
}

/** A aplicação real, com banco e filas reais; a IA e a rede das fontes são simuladas. */
export async function createTestApp(options: { logStream?: Writable } = {}): Promise<TestApp> {
  const ai = new FakeAiProvider();
  const sources = new FakeSourceHttp();
  let builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(AI_PROVIDER)
    .useValue(ai)
    .overrideProvider(SourceHttpClient)
    .useValue(sources);

  if (options.logStream) {
    const params = loggerOptions({ LOG_LEVEL: 'trace', NODE_ENV: 'test' });
    builder = builder.overrideProvider(PARAMS_PROVIDER_TOKEN).useValue({
      pinoHttp: [params.pinoHttp, options.logStream],
    });
  }

  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication<INestApplication<Server>>();
  setupApp(app);
  await app.init();
  const prisma = app.get(PrismaService);

  return {
    app,
    ai,
    sources,
    prisma,
    http: () => request(app.getHttpServer()),
    reset: async () => {
      ai.reset();
      sources.reset();
      await prisma.$executeRaw`TRUNCATE users, jobs, sources, ai_usage CASCADE`;
      await app.get(SourcesService).ensureBuiltInSources();
    },
    close: async () => {
      for (const name of Object.values(QUEUES)) {
        await app.get<Queue>(getQueueToken(name)).obliterate({ force: true });
      }
      await app.close();
    },
  };
}

export async function registerUser(
  testApp: TestApp,
  email = 'pessoa@example.com',
): Promise<{ token: string; auth: { Authorization: string }; userId: string }> {
  const response = await testApp
    .http()
    .post('/auth/register')
    .set('x-token-transport', 'body')
    .send({ name: 'Pessoa de Teste', email, password: 'senha-bem-grande' })
    .expect(201);
  const body = response.body as AuthResponse;

  return {
    token: body.accessToken,
    auth: { Authorization: `Bearer ${body.accessToken}` },
    userId: body.user.id,
  };
}

/**
 * Espera todas as filas esvaziarem. Cada etapa enfileira a seguinte antes de
 * terminar, então duas leituras seguidas sem nada pendente indicam o fim.
 */
export async function waitForQueues(testApp: TestApp): Promise<void> {
  const queues = Object.values(QUEUES).map((name) => testApp.app.get<Queue>(getQueueToken(name)));
  let quietReads = 0;

  await waitFor(
    async () => {
      const counts = await Promise.all(
        queues.map((queue) => queue.getJobCounts('waiting', 'active', 'prioritized')),
      );
      const pending = counts.some((count) => Object.values(count).some((n) => n > 0));
      quietReads = pending ? 0 : quietReads + 1;
      return quietReads;
    },
    (reads) => reads >= 3,
  );
}

/** Aguarda um efeito assíncrono das filas. */
export async function waitFor<T>(
  read: () => Promise<T>,
  done: (value: T) => boolean,
  timeoutMs = 10_000,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await read();
    if (done(value)) return value;
    if (Date.now() > deadline) throw new Error('Tempo esgotado aguardando a fila');
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}
