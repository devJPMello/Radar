import { InjectQueue } from '@nestjs/bullmq';
import { HttpStatus, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { IngestionRun, Paginated, PaginationQuery, Source } from '@radar/shared';
import type { Queue } from 'bullmq';
import { z } from 'zod';

import { ApiException } from '../common/errors/api.exception';
import { toSafeError } from '../common/errors/safe-error';
import type { Env } from '../config/env';
import type { Source as SourceRow } from '../generated/prisma/client';
import { COLLECTION_JOB_OPTIONS, type CollectionJob } from '../ingestion/ingestion.queues';
import { PrismaService } from '../prisma/prisma.service';
import { QUEUES } from '../queue/queue.module';
import { BUILT_IN_SOURCES } from './built-in-sources';
import { isCollectable } from './source-adapter';
import { SourceRegistry } from './source-registry';
import { toRun, toSource } from './source.mapper';

const HOUR_MS = 60 * 60 * 1000;
const intervalSchema = z.object({ intervalHours: z.number().positive() });
const WITH_LAST_RUN = { runs: { orderBy: { startedAt: 'desc' }, take: 1 } } as const;

export function intervalHoursOf(source: Pick<SourceRow, 'config'>): number | null {
  return intervalSchema.safeParse(source.config).data?.intervalHours ?? null;
}

@Injectable()
export class SourcesService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SourcesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: SourceRegistry,
    private readonly config: ConfigService<Env, true>,
    @InjectQueue(QUEUES.sourceCollection) private readonly queue: Queue<CollectionJob>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      await this.ensureBuiltInSources();
      for (const source of await this.prisma.source.findMany()) {
        await this.syncSchedule(source);
      }
    } catch (error) {
      // Sem banco migrado ou sem Redis a API ainda sobe e informa isso no /health.
      this.logger.error({ error: toSafeError(error) }, 'Não foi possível agendar as coletas');
    }
  }

  async ensureBuiltInSources(): Promise<void> {
    for (const { key, name, type, config } of BUILT_IN_SOURCES) {
      await this.prisma.source.upsert({
        where: { key },
        create: { key, name, type, config },
        update: { name },
      });
    }
  }

  async list(): Promise<Source[]> {
    const rows = await this.prisma.source.findMany({
      orderBy: { key: 'asc' },
      include: WITH_LAST_RUN,
    });
    return rows.map((row) => toSource(row, intervalHoursOf(row)));
  }

  async setEnabled(id: string, enabled: boolean): Promise<Source> {
    await this.findOrFail(id);
    const row = await this.prisma.source.update({
      where: { id },
      data: { enabled },
      include: WITH_LAST_RUN,
    });
    await this.syncSchedule(row);
    return toSource(row, intervalHoursOf(row));
  }

  /** Coleta agora, respeitando o limite diário da fonte. */
  async triggerRun(id: string): Promise<void> {
    const source = await this.findOrFail(id);
    if (!source.enabled || !isCollectable(this.registry.get(source.type))) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'SOURCE_NOT_COLLECTABLE',
        'Esta fonte está desligada ou não tem coleta automática',
      );
    }
    await this.queue.add('collect', { sourceId: id }, COLLECTION_JOB_OPTIONS);
  }

  async listRuns(id: string, query: PaginationQuery): Promise<Paginated<IngestionRun>> {
    await this.findOrFail(id);
    const { page, pageSize } = query;
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.ingestionRun.findMany({
        where: { sourceId: id },
        orderBy: { startedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.ingestionRun.count({ where: { sourceId: id } }),
    ]);
    return { items: rows.map(toRun), page, pageSize, total };
  }

  /** Cria, atualiza ou remove o agendamento recorrente de uma fonte. */
  async syncSchedule(source: SourceRow): Promise<void> {
    const schedulerId = `collect-${source.id}`;
    const hours = intervalHoursOf(source);
    const scheduled =
      this.config.get('INGESTION_SCHEDULE_ENABLED', { infer: true }) &&
      source.enabled &&
      hours !== null &&
      isCollectable(this.registry.get(source.type));

    if (!scheduled) {
      await this.queue.removeJobScheduler(schedulerId);
      return;
    }
    await this.queue.upsertJobScheduler(
      schedulerId,
      { every: hours * HOUR_MS },
      { name: 'collect', data: { sourceId: source.id }, opts: COLLECTION_JOB_OPTIONS },
    );
  }

  private async findOrFail(id: string): Promise<SourceRow> {
    const source = await this.prisma.source.findUnique({ where: { id } });
    if (!source) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Fonte não encontrada');
    }
    return source;
  }
}
