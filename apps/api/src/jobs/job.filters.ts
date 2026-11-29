import type { FeedQuery, JobsQuery } from '@radar/shared';

import type { Prisma } from '../generated/prisma/client';
import type { ScoringConfig } from '../matching/scoring/scoring-config';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Busca por texto e por fonte. Cada item é uma condição que precisa valer. */
export function jobSearch(
  userId: string,
  { q, source }: Pick<JobsQuery, 'q' | 'source'>,
): Prisma.JobWhereInput[] {
  const conditions: Prisma.JobWhereInput[] = [];
  if (q) {
    const contains = { contains: q, mode: 'insensitive' as const };
    conditions.push({ OR: [{ title: contains }, { company: contains }] });
  }
  if (source) {
    conditions.push({
      postings: {
        some: {
          source: { key: source },
          OR: [{ submittedById: null }, { submittedById: userId }],
        },
      },
    });
  }
  return conditions;
}

/**
 * Filtros rápidos do feed. Como nos filtros eliminatórios, o que o anúncio não
 * informa não é escondido, exceto quando o filtro pede a própria informação.
 */
export function feedFilters(
  userId: string,
  query: FeedQuery,
  alerts: ScoringConfig['alerts'],
  now = new Date(),
): Prisma.JobWhereInput[] {
  const conditions = jobSearch(userId, query);
  const analysis = (where: Prisma.JobAnalysisWhereInput) => ({ analysis: { is: where } });

  if (query.workModel) conditions.push(analysis({ workModel: query.workModel }));
  if (query.level) conditions.push(analysis({ realLevel: query.level }));
  if (query.contractType) conditions.push(analysis({ contractType: query.contractType }));
  if (query.withSalary) {
    conditions.push(analysis({ OR: [{ salaryMin: { not: null } }, { salaryMax: { not: null } }] }));
  }
  if (query.noEnglish) {
    conditions.push(analysis({ OR: [{ requiresEnglish: false }, { requiresEnglish: null }] }));
  }
  if (query.recent) {
    const oldest = new Date(now.getTime() - alerts.oldPostingDays * DAY_MS);
    conditions.push({ publishedAt: { gte: oldest } });
  }
  if (query.honestLevel) {
    // O contrário do alerta, escrito por extenso: em SQL, NOT não alcança nulos.
    conditions.push(
      analysis({
        OR: [
          { titleLevel: null },
          { titleLevel: { not: 'JUNIOR' } },
          { minYearsExperience: null },
          { minYearsExperience: { lt: alerts.juniorTitleMinYears } },
        ],
      }),
    );
  }
  return conditions;
}
