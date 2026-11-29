import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { JobDetail, JobsQuery, JobSummary, Paginated, SourceOption } from '@radar/shared';

import { ApiException } from '../common/errors/api.exception';
import { toMatchDto } from '../matching/match.mapper';
import type { ScoringConfig } from '../matching/scoring/scoring-config';
import { SCORING_CONFIG } from '../matching/scoring/scoring.module';
import { PrismaService } from '../prisma/prisma.service';
import { jobSearch } from './job.filters';
import { jobInclude, toJobSummary, visibleTo } from './job.mapper';

@Injectable()
export class JobsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(SCORING_CONFIG) private readonly scoring: ScoringConfig,
  ) {}

  /** Todas as vagas abertas, analisadas ou não, das mais recentes às mais antigas. */
  async list(userId: string, query: JobsQuery): Promise<Paginated<JobSummary>> {
    const { page, pageSize } = query;
    const where = { ...visibleTo(userId), closedAt: null, AND: jobSearch(userId, query) };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.job.findMany({
        where,
        orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        omit: { description: true },
        include: jobInclude(userId),
      }),
      this.prisma.job.count({ where }),
    ]);
    const now = new Date();
    return {
      items: rows.map((row) => toJobSummary(row, this.scoring.alerts, now)),
      page,
      pageSize,
      total,
    };
  }

  /** Fontes com vagas abertas, para o filtro. */
  async listSources(userId: string): Promise<SourceOption[]> {
    return this.prisma.source.findMany({
      where: { postings: { some: { job: { ...visibleTo(userId), closedAt: null } } } },
      orderBy: { name: 'asc' },
      select: { key: true, name: true },
    });
  }

  async get(userId: string, id: string): Promise<JobDetail> {
    const row = await this.prisma.job.findFirst({
      where: { id, ...visibleTo(userId) },
      include: jobInclude(userId),
    });
    if (!row) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Vaga não encontrada');
    }
    const [match] = row.matches;
    return {
      ...toJobSummary(row, this.scoring.alerts),
      description: row.description,
      match: match ? toMatchDto(match) : null,
    };
  }
}
