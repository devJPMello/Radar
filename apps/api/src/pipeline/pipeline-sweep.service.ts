import { Inject, Injectable, Logger } from '@nestjs/common';

import { AiService } from '../ai/ai.service';
import { scoringVersion } from '../matching/scoring/compute-match';
import type { ScoringConfig } from '../matching/scoring/scoring-config';
import { SCORING_CONFIG } from '../matching/scoring/scoring.module';
import { PrismaService } from '../prisma/prisma.service';
import { PipelineQueue } from './pipeline.queue';

const BATCH_SIZE = 500;

/**
 * Recupera o que ficou pelo caminho: vagas coletadas sem chave de IA ou com o
 * limite diário esgotado, troca do modelo de embedding, mudança nos pesos do
 * score e pedidos perdidos.
 */
@Injectable()
export class PipelineSweepService {
  private readonly logger = new Logger(PipelineSweepService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly pipeline: PipelineQueue,
    @Inject(SCORING_CONFIG) private readonly config: ScoringConfig,
  ) {}

  async sweep(): Promise<void> {
    const extraction = await this.resumeExtraction();
    const embedding = await this.refreshEmbeddings();
    const matching = await this.refreshMatches();
    this.logger.log({ extraction, embedding, matching }, 'Varredura do pipeline');
  }

  private async resumeExtraction(): Promise<number> {
    if (!this.ai.isConfigured || !(await this.ai.hasBudget())) return 0;

    const jobs = await this.prisma.job.findMany({
      where: { closedAt: null, extractionStatus: 'PENDING' },
      orderBy: { publishedAt: 'desc' },
      take: BATCH_SIZE,
      select: { id: true, contentHash: true },
    });
    for (const job of jobs) await this.pipeline.enqueueExtraction(job.id, job.contentHash);
    return jobs.length;
  }

  private async refreshEmbeddings(): Promise<number> {
    if (!this.ai.isConfigured || !(await this.ai.hasBudget())) return 0;
    const model = this.ai.embeddingModel;

    const jobs = await this.prisma.job.findMany({
      where: {
        closedAt: null,
        analysis: { isNot: null },
        OR: [{ embeddingModel: null }, { embeddingModel: { not: model } }],
      },
      orderBy: { publishedAt: 'desc' },
      take: BATCH_SIZE,
      select: { id: true, contentHash: true },
    });
    for (const job of jobs) await this.pipeline.enqueueEmbedding(job.id, job.contentHash);
    return jobs.length;
  }

  private async refreshMatches(): Promise<number> {
    const outdated = await this.prisma.match.findMany({
      where: {
        scoringVersion: { not: scoringVersion(this.config) },
        job: { closedAt: null, analysis: { isNot: null } },
      },
      distinct: ['userId'],
      select: { userId: true },
    });
    for (const { userId } of outdated) await this.pipeline.enqueueMatching({ userId });

    const unmatched = await this.prisma.job.findMany({
      where: { closedAt: null, analysis: { isNot: null }, matches: { none: {} } },
      take: BATCH_SIZE,
      select: { id: true },
    });
    for (const { id } of unmatched) await this.pipeline.enqueueMatching({ jobId: id });

    return outdated.length + unmatched.length;
  }
}
