import { Inject, Injectable } from '@nestjs/common';
import type { Feed, FeedQuery } from '@radar/shared';

import type { Prisma } from '../generated/prisma/client';
import { feedFilters } from '../jobs/job.filters';
import { jobInclude, toJobSummary, visibleTo } from '../jobs/job.mapper';
import { PrismaService } from '../prisma/prisma.service';
import { toMatchDto } from './match.mapper';
import type { ScoringConfig } from './scoring/scoring-config';
import { SCORING_CONFIG } from './scoring/scoring.module';

@Injectable()
export class FeedService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(SCORING_CONFIG) private readonly config: ScoringConfig,
  ) {}

  /**
   * Vagas abertas que passam pelos filtros eliminatórios, da maior para a menor
   * nota. As descartadas só aparecem quando pedidas.
   */
  async list(userId: string, query: FeedQuery): Promise<Feed> {
    const { page, pageSize } = query;
    const openJobs: Prisma.JobWhereInput = { ...visibleTo(userId), closedAt: null };
    const where: Prisma.MatchWhereInput = {
      userId,
      ...(query.dismissed
        ? { dismissedAt: { not: null } }
        : { isEligible: true, dismissedAt: null }),
      job: { ...openJobs, AND: feedFilters(userId, query, this.config.alerts) },
    };

    // Mesma fotografia do banco para a página e para o total.
    const [rows, total, pendingAnalysis] = await this.prisma.$transaction(
      [
        this.prisma.match.findMany({
          where,
          orderBy: [{ score: 'desc' }, { job: { publishedAt: 'desc' } }, { jobId: 'desc' }],
          skip: (page - 1) * pageSize,
          take: pageSize,
          include: { job: { include: jobInclude(userId) } },
        }),
        this.prisma.match.count({ where }),
        this.prisma.job.count({ where: { ...openJobs, extractionStatus: 'PENDING' } }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );

    const now = new Date();
    return {
      items: rows.map((row) => ({
        ...toJobSummary(row.job, this.config.alerts, now),
        match: toMatchDto(row),
      })),
      page,
      pageSize,
      total,
      pendingAnalysis,
    };
  }
}
