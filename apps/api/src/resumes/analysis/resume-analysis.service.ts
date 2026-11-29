import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import {
  type ResumeAnalysis,
  resumeAnalysisResultSchema,
  type ResumeAnalysisState,
} from '@radar/shared';
import type { Queue } from 'bullmq';

import { AiService } from '../../ai/ai.service';
import type {
  ResumeAnalysis as ResumeAnalysisRow,
  ResumeVersion,
} from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { QUEUES } from '../../queue/queue.module';
import { buildResumeJobPrompt } from '../ai-context';
import { assertAiAvailable, enqueueOrFail } from '../ai-queue';
import { type AnalyzedJob, ResumeContextService, toVersionRef } from '../resume-context.service';
import {
  RESUME_ANALYSIS_PROMPT_VERSION,
  RESUME_ANALYSIS_SYSTEM_PROMPT,
} from './resume-analysis.prompt';
import { resumeAnalysisOutputSchema } from './resume-analysis.schema';
import { toAnalysisResult } from './to-analysis-result';

export interface ResumeAnalysisJob {
  analysisId: string;
}

@Injectable()
export class ResumeAnalysisService {
  private readonly logger = new Logger(ResumeAnalysisService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly context: ResumeContextService,
    @InjectQueue(QUEUES.resumeAnalysis) private readonly queue: Queue<ResumeAnalysisJob>,
  ) {}

  /** A análise em cache do par (versão do currículo, texto atual da vaga). */
  async state(userId: string, jobId: string, versionId?: string): Promise<ResumeAnalysisState> {
    const job = await this.context.findJob(userId, jobId);
    const version = await this.context.findVersion(userId, versionId);
    const row = version && (await this.findCached(job, version.id));

    return {
      aiAvailable: this.ai.isConfigured,
      resumeVersion: version && toVersionRef(version),
      analysis: row && version ? toAnalysis(row, version) : null,
    };
  }

  /**
   * Pede a análise. Uma já concluída é devolvida sem chamar a IA; uma que falhou
   * só é refeita porque alguém pediu.
   */
  async request(userId: string, jobId: string, versionId?: string): Promise<ResumeAnalysis> {
    const job = await this.context.findJob(userId, jobId);
    const version = await this.context.requireVersion(userId, versionId);
    const cached = await this.findCached(job, version.id);
    if (cached?.status === 'COMPLETED') return toAnalysis(cached, version);

    assertAiAvailable(this.ai);
    const fresh = {
      status: 'PENDING' as const,
      failureReason: null,
      promptVersion: RESUME_ANALYSIS_PROMPT_VERSION,
    };
    const row =
      cached?.status === 'PENDING'
        ? cached
        : await this.prisma.resumeAnalysis.upsert({
            where: { resumeVersionId_jobId_jobContentHash: cacheKey(job, version.id) },
            create: { ...cacheKey(job, version.id), userId, ...fresh },
            update: fresh,
          });

    // Repetir o pedido de uma pendente recupera um job perdido; a fila ignora duplicados.
    await enqueueOrFail(
      this.logger,
      () => this.queue.add('analyze', { analysisId: row.id }, { deduplication: { id: row.id } }),
      (code) => this.markFailed(row.id, code),
    );
    return toAnalysis(row, version);
  }

  /** Chamado pela fila. Só age sobre análises ainda pendentes. */
  async analyze(analysisId: string): Promise<void> {
    const row = await this.prisma.resumeAnalysis.findFirst({
      where: { id: analysisId, status: 'PENDING' },
      include: { resumeVersion: true, job: { include: { analysis: true } } },
    });
    if (!row) return;
    // O texto mudou antes da chamada: a análise pedida já não faz sentido.
    if (row.job.contentHash !== row.jobContentHash) {
      return this.markFailed(analysisId, 'JOB_CHANGED');
    }

    const skills = await this.context.profileSkills(row.userId);
    const input = this.context.context(row.job, row.resumeVersion, skills);
    const { data, ...provenance } = await this.ai.generateStructured({
      operation: 'RESUME_ANALYSIS',
      userId: row.userId,
      schemaName: 'resume_analysis',
      schema: resumeAnalysisOutputSchema,
      system: RESUME_ANALYSIS_SYSTEM_PROMPT,
      prompt: buildResumeJobPrompt(input),
    });

    const { score, result } = toAnalysisResult(data, input.resume);
    await this.prisma.resumeAnalysis.updateMany({
      where: { id: analysisId, status: 'PENDING' },
      data: { status: 'COMPLETED', score, result, ...provenance },
    });
  }

  async markFailed(id: string, reason: string): Promise<void> {
    await this.prisma.resumeAnalysis.updateMany({
      where: { id, status: 'PENDING' },
      data: { status: 'FAILED', failureReason: reason },
    });
  }

  private findCached(job: AnalyzedJob, versionId: string): Promise<ResumeAnalysisRow | null> {
    return this.prisma.resumeAnalysis.findUnique({
      where: { resumeVersionId_jobId_jobContentHash: cacheKey(job, versionId) },
    });
  }
}

const cacheKey = (job: AnalyzedJob, resumeVersionId: string) => ({
  resumeVersionId,
  jobId: job.id,
  jobContentHash: job.contentHash,
});

function toAnalysis(row: ResumeAnalysisRow, version: ResumeVersion): ResumeAnalysis {
  const completed = row.status === 'COMPLETED';
  return {
    id: row.id,
    jobId: row.jobId,
    resumeVersion: toVersionRef(version),
    status: row.status,
    score: completed ? row.score : null,
    result: completed ? resumeAnalysisResultSchema.parse(row.result) : null,
    failureReason: row.failureReason,
    updatedAt: row.updatedAt.toISOString(),
  };
}
