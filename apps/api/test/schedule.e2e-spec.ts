import './helpers/enable-schedule';

import { getQueueToken } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';

import { QUEUES } from '../src/queue/queue.module';
import { SourcesService } from '../src/sources/sources.service';
import { createTestApp, type TestApp } from './helpers/app';

describe('agendamento das coletas', () => {
  let t: TestApp;
  let queue: Queue;

  beforeAll(async () => {
    t = await createTestApp();
    queue = t.app.get<Queue>(getQueueToken(QUEUES.sourceCollection));
  });
  afterAll(async () => {
    for (const scheduler of await queue.getJobSchedulers()) {
      await queue.removeJobScheduler(scheduler.key);
    }
    await t.close();
  });

  const intervals = async () =>
    (await queue.getJobSchedulers()).map((s) => Number(s.every) / 3_600_000).sort();

  it('agenda cada fonte automática no seu intervalo, com retry e backoff', async () => {
    await t.reset();
    // A inicialização criou agendamentos para fontes apagadas pelo reset.
    for (const scheduler of await queue.getJobSchedulers()) {
      await queue.removeJobScheduler(scheduler.key);
    }
    await t.app.get(SourcesService).onApplicationBootstrap();

    await expect(intervals()).resolves.toEqual([4, 4, 6]);
    for (const scheduler of await queue.getJobSchedulers()) {
      expect(scheduler.template?.opts).toMatchObject({
        attempts: 5,
        backoff: { type: 'exponential', delay: 60_000 },
      });
    }
  });

  it('remove o agendamento de uma fonte desligada', async () => {
    const remotive = await t.prisma.source.findUniqueOrThrow({ where: { key: 'remotive' } });

    await t.app.get(SourcesService).setEnabled(remotive.id, false);

    await expect(intervals()).resolves.toEqual([4, 4]);
  });
});
