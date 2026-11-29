import { Inject, Injectable } from '@nestjs/common';
import type { Insights } from '@radar/shared';

import type { Prisma } from '../generated/prisma/client';
import { visibleTo } from '../jobs/job.mapper';
import type { ScoringConfig } from '../matching/scoring/scoring-config';
import { SCORING_CONFIG } from '../matching/scoring/scoring.module';
import { PrismaService } from '../prisma/prisma.service';
import { summarizeApplications } from './application-insights';
import { topSkills } from './top-skills';

const TOP_SKILLS = 8;

@Injectable()
export class InsightsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(SCORING_CONFIG) private readonly config: ScoringConfig,
  ) {}

  async get(userId: string): Promise<Insights> {
    const [applications, market] = await Promise.all([
      this.prisma.application.findMany({
        where: { userId },
        select: {
          stage: true,
          stageChangedAt: true,
          followedUpAt: true,
          appliedAt: true,
          events: {
            orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }],
            select: { toStage: true, occurredAt: true },
          },
        },
      }),
      this.market(userId),
    ]);

    return { applications: summarizeApplications(applications), market };
  }

  /** Retrato das vagas abertas que a pessoa pode ver. */
  private async market(userId: string): Promise<Insights['market']> {
    const open: Prisma.JobWhereInput = { ...visibleTo(userId), closedAt: null };
    const count = (where: Prisma.JobAnalysisWhereInput = {}) =>
      this.prisma.jobAnalysis.count({ where: { ...where, job: open } });

    const [analyzedJobs, juniorTitleJobs, juniorOnlyInTitle, salaryNotInformed, feed] =
      await Promise.all([
        count(),
        count({ titleLevel: 'JUNIOR' }),
        count({
          titleLevel: 'JUNIOR',
          minYearsExperience: { gte: this.config.alerts.juniorTitleMinYears },
        }),
        count({ salaryMin: null, salaryMax: null }),
        this.prisma.match.findMany({
          where: { userId, isEligible: true, dismissedAt: null, job: open },
          select: { missingSkills: true },
        }),
      ]);

    return {
      analyzedJobs,
      juniorTitleJobs,
      juniorOnlyInTitle,
      salaryNotInformed,
      topMissingSkills: topSkills(
        feed.map((match) => match.missingSkills),
        TOP_SKILLS,
      ),
      feedJobs: feed.length,
    };
  }
}
