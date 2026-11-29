import type { JobApplication, JobSummary } from '@radar/shared';

import { toAnalysisDto } from '../analysis/job-analysis.mapper';
import type { Prisma } from '../generated/prisma/client';
import { computeAlerts } from '../matching/scoring/compute-alerts';
import type { ScoringConfig } from '../matching/scoring/scoring-config';

/** Vagas públicas e as que a própria pessoa cadastrou. */
export const visibleTo = (userId: string) =>
  ({
    OR: [{ isPublic: true }, { submissions: { some: { userId } } }],
  }) satisfies Prisma.JobWhereInput;

/** Relações exibidas junto de uma vaga. Nunca o link manual de outra pessoa. */
export const jobInclude = (userId: string) =>
  ({
    analysis: true,
    applications: { where: { userId }, select: { id: true, stage: true, appliedAt: true } },
    matches: { where: { userId } },
    postings: {
      where: { OR: [{ submittedById: null }, { submittedById: userId }] },
      orderBy: { firstSeenAt: 'asc' },
      select: { url: true, source: { select: { key: true, name: true } } },
    },
  }) satisfies Prisma.JobInclude;

export type JobRow = Prisma.JobGetPayload<{ include: ReturnType<typeof jobInclude> }>;

export function toJobApplication(row: JobRow['applications'][number]): JobApplication {
  return { id: row.id, stage: row.stage, appliedAt: row.appliedAt?.toISOString() ?? null };
}

export function toJobSummary(
  row: Omit<JobRow, 'description'>,
  alerts: ScoringConfig['alerts'],
  now = new Date(),
): JobSummary {
  const analysis = row.analysis ? toAnalysisDto(row.analysis) : null;
  const [application] = row.applications;

  return {
    id: row.id,
    title: row.title,
    company: row.company,
    location: row.location,
    url: row.url,
    tags: row.tags,
    publishedAt: row.publishedAt.toISOString(),
    closedAt: row.closedAt?.toISOString() ?? null,
    sources: row.postings.map(({ url, source }) => ({ key: source.key, name: source.name, url })),
    analysisStatus: row.extractionStatus,
    analysis,
    alerts: computeAlerts({ publishedAt: row.publishedAt, analysis }, alerts, now),
    application: application ? toJobApplication(application) : null,
    dismissed: row.matches.some((match) => match.dismissedAt !== null),
  };
}
