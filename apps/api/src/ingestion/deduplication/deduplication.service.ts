import { Injectable } from '@nestjs/common';

import type { AiTaskStatus, Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { toJobContent } from '../job-content';
import { refreshJob } from '../job-refresh';
import { type StoredNormalized, storedNormalizedSchema } from '../stored-normalized';
import { DEDUPLICATION_RULES, isDuplicate } from './is-duplicate';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_CANDIDATES = 50;

/** A vaga resultante, para a etapa seguinte decidir o que fazer. */
export interface DeduplicatedJob {
  id: string;
  contentHash: string;
  extractionStatus: AiTaskStatus;
}

@Injectable()
export class DeduplicationService {
  constructor(private readonly prisma: PrismaService) {}

  /** Liga a publicação a uma vaga existente ou cria uma nova. */
  async deduplicate(postingId: string, runId?: string): Promise<DeduplicatedJob | null> {
    return this.prisma.$transaction(async (tx) => {
      // Uma deduplicação por vez: duas simultâneas poderiam criar a mesma vaga.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('job-deduplication', 0))`;

      const posting = await tx.jobPosting.findUnique({ where: { id: postingId } });
      const normalized = storedNormalizedSchema.safeParse(posting?.normalized).data;
      if (!posting || !normalized || posting.processedHash === normalized.sourceHash) {
        return null;
      }

      let jobId = posting.jobId;
      let isNewDuplicate = false;
      if (!jobId) {
        jobId = await this.findMatch(tx, normalized, posting.submittedById);
        isNewDuplicate = jobId !== null;
        jobId ??= (
          await tx.job.create({
            data: { ...toJobContent(normalized), isPublic: !posting.submittedById },
            select: { id: true },
          })
        ).id;
      }

      await tx.jobPosting.update({
        where: { id: postingId },
        data: { jobId, processedHash: normalized.sourceHash },
      });
      if (posting.submittedById) {
        await tx.jobSubmission.createMany({
          data: { userId: posting.submittedById, jobId },
          skipDuplicates: true,
        });
      }
      await refreshJob(tx, jobId);

      if (isNewDuplicate && runId) {
        await tx.ingestionRun.updateMany({
          where: { id: runId },
          data: { duplicateCount: { increment: 1 } },
        });
      }
      return tx.job.findUniqueOrThrow({
        where: { id: jobId },
        select: { id: true, contentHash: true, extractionStatus: true },
      });
    });
  }

  private async findMatch(
    tx: Prisma.TransactionClient,
    normalized: StoredNormalized,
    submittedById: string | null,
  ): Promise<string | null> {
    const content = toJobContent(normalized);
    const range = DEDUPLICATION_RULES.maxDaysApart * DAY_MS;

    const candidates = await tx.job.findMany({
      where: {
        normalizedTitle: content.normalizedTitle,
        publishedAt: {
          gte: new Date(content.publishedAt.getTime() - range),
          lte: new Date(content.publishedAt.getTime() + range),
        },
        // Um cadastro manual nunca é unido à vaga privada de outra pessoa.
        ...(submittedById
          ? { OR: [{ isPublic: true }, { submissions: { some: { userId: submittedById } } }] }
          : {}),
      },
      orderBy: [{ isPublic: 'desc' }, { publishedAt: 'desc' }],
      take: MAX_CANDIDATES,
      select: { id: true, normalizedTitle: true, normalizedCompany: true, description: true },
    });

    return candidates.find((candidate) => isDuplicate(candidate, content))?.id ?? null;
  }
}
