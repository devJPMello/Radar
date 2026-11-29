import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';

import { toSafeError } from '../common/errors/safe-error';
import { contentHash } from '../common/hash';
import { canonicalizeUrl } from '../common/url';
import type { Source } from '../generated/prisma/client';
import { PipelineQueue } from '../pipeline/pipeline.queue';
import { PrismaService } from '../prisma/prisma.service';
import { QUEUES } from '../queue/queue.module';
import { type CollectableAdapter, isCollectable, type RawPosting } from '../sources/source-adapter';
import { SourceRegistry } from '../sources/source-registry';
import type { PipelineJob } from './ingestion.queues';
import { refreshJob } from './job-refresh';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Folga para a quarta coleta do dia não esbarrar no limite por poucos segundos. */
const QUOTA_WINDOW_MS = DAY_MS - 10 * 60 * 1000;

interface Saved {
  created: number;
  updated: number;
  /** Publicações que ainda precisam passar pelo pipeline. */
  pending: string[];
  /** Vagas cuja situação (aberta ou fechada) mudou. */
  affectedJobs: Set<string>;
}

@Injectable()
export class CollectionService {
  private readonly logger = new Logger(CollectionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: SourceRegistry,
    @InjectQueue(QUEUES.jobNormalization) private readonly normalization: Queue<PipelineJob>,
    private readonly pipeline: PipelineQueue,
  ) {}

  async collect(sourceId: string): Promise<void> {
    const source = await this.prisma.source.findUnique({ where: { id: sourceId } });
    if (!source?.enabled) return;

    const adapter = this.registry.get(source.type);
    if (!isCollectable(adapter)) return;
    if (await this.isOverDailyQuota(source, adapter)) {
      this.logger.warn({ source: source.key }, 'Coleta ignorada: limite diário da fonte');
      return;
    }

    const run = await this.prisma.ingestionRun.create({ data: { sourceId } });
    try {
      const now = new Date();
      const result = await adapter.collect({ config: source.config, cursor: source.cursor, now });
      const saved = await this.save(source.id, result.postings, now);
      if (adapter.staleAfterDays) {
        await this.closeStale(source.id, adapter.staleAfterDays, now, saved.affectedJobs);
      }

      for (const jobId of saved.affectedJobs) {
        await this.prisma.$transaction((tx) => refreshJob(tx, jobId));
        // Uma vaga reaberta pode ter perdido mudanças de preferências.
        await this.pipeline.enqueueMatching({ jobId });
      }
      await this.normalization.addBulk(
        saved.pending.map((postingId) => ({
          name: 'normalize',
          data: { postingId, runId: run.id },
        })),
      );

      // O cursor só avança depois que tudo foi salvo e enfileirado.
      await this.prisma.source.update({
        where: { id: source.id },
        data: { cursor: result.cursor ?? undefined, lastSuccessAt: now },
      });
      await this.prisma.ingestionRun.update({
        where: { id: run.id },
        data: {
          status: 'SUCCEEDED',
          fetchedCount: result.postings.length,
          createdCount: saved.created,
          updatedCount: saved.updated,
          finishedAt: new Date(),
        },
      });
      this.logger.log(
        {
          source: source.key,
          fetched: result.postings.length,
          created: saved.created,
          updated: saved.updated,
          invalid: result.invalid,
        },
        'Coleta concluída',
      );
    } catch (error) {
      const { code } = error as { code?: unknown };
      await this.prisma.ingestionRun.update({
        where: { id: run.id },
        data: {
          status: 'FAILED',
          errorMessage: typeof code === 'string' ? code : 'INTERNAL_ERROR',
          finishedAt: new Date(),
        },
      });
      this.logger.warn({ source: source.key, error: toSafeError(error) }, 'Coleta falhou');
      throw error;
    }
  }

  private async isOverDailyQuota(source: Source, adapter: CollectableAdapter): Promise<boolean> {
    if (!adapter.maxRunsPerDay) return false;
    const runs = await this.prisma.ingestionRun.count({
      where: { sourceId: source.id, startedAt: { gt: new Date(Date.now() - QUOTA_WINDOW_MS) } },
    });
    return runs >= adapter.maxRunsPerDay;
  }

  private async save(sourceId: string, postings: RawPosting[], now: Date): Promise<Saved> {
    const known = await this.prisma.jobPosting.findMany({
      where: { sourceId, externalId: { in: postings.map((posting) => posting.externalId) } },
      select: {
        id: true,
        externalId: true,
        jobId: true,
        contentHash: true,
        processedHash: true,
        closedAt: true,
      },
    });
    const byExternalId = new Map(known.map((posting) => [posting.externalId, posting]));
    const saved: Saved = { created: 0, updated: 0, pending: [], affectedJobs: new Set() };

    for (const posting of postings) {
      const previous = byExternalId.get(posting.externalId);
      if (!previous && !posting.creatable) continue;

      const hash = contentHash(posting.payload);
      const closedAt = posting.closed ? (previous?.closedAt ?? now) : null;
      const data = {
        url: canonicalizeUrl(posting.url),
        rawPayload: posting.payload,
        contentHash: hash,
        publishedAt: posting.publishedAt,
        lastSeenAt: now,
        closedAt,
      };
      const { id } = await this.prisma.jobPosting.upsert({
        where: { sourceId_externalId: { sourceId, externalId: posting.externalId } },
        create: { ...data, sourceId, externalId: posting.externalId },
        update: data,
        select: { id: true },
      });

      if (!previous) saved.created += 1;
      else if (previous.contentHash !== hash) saved.updated += 1;

      if (previous?.jobId && Boolean(previous.closedAt) !== posting.closed) {
        saved.affectedJobs.add(previous.jobId);
      }
      // Inclui o que ficou pelo caminho em coletas anteriores.
      if (!posting.closed && previous?.processedHash !== hash) saved.pending.push(id);
    }
    return saved;
  }

  private async closeStale(
    sourceId: string,
    days: number,
    now: Date,
    affectedJobs: Set<string>,
  ): Promise<void> {
    const where = {
      sourceId,
      closedAt: null,
      lastSeenAt: { lt: new Date(now.getTime() - days * DAY_MS) },
    };
    const stale = await this.prisma.jobPosting.findMany({ where, select: { jobId: true } });
    if (!stale.length) return;

    await this.prisma.jobPosting.updateMany({ where, data: { closedAt: now } });
    for (const { jobId } of stale) if (jobId) affectedJobs.add(jobId);
  }
}
