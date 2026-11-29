import { Injectable } from '@nestjs/common';
import type { JobAnalysis } from '@radar/shared';

import { AiError } from '../../ai/ai.errors';
import { AiService } from '../../ai/ai.service';
import { PrismaService } from '../../prisma/prisma.service';
import { toAnalysisColumns } from '../job-analysis.mapper';
import {
  buildJobExtractionPrompt,
  JOB_EXTRACTION_PROMPT_VERSION,
  JOB_EXTRACTION_SYSTEM_PROMPT,
} from './job-extraction.prompt';
import { jobExtractionSchema } from './job-extraction.schema';
import { toJobAnalysis } from './to-job-analysis';

interface Provenance {
  provider: string;
  model: string;
}

@Injectable()
export class JobExtractionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
  ) {}

  /**
   * Etapa 3 do pipeline. A IA só é chamada para texto nunca analisado.
   * Devolve verdadeiro quando a vaga passa a ter análise do texto atual.
   */
  async extract(jobId: string): Promise<boolean> {
    const job = await this.prisma.job.findUnique({
      where: { id: jobId },
      include: { analysis: { select: { contentHash: true } } },
    });
    if (!job || job.closedAt) return false;
    const { contentHash } = job;

    if (job.analysis?.contentHash === contentHash) {
      await this.setStatus(jobId, contentHash, 'COMPLETED');
      return true;
    }
    if (job.extractionFailedHash === contentHash) {
      await this.setStatus(jobId, contentHash, 'FAILED');
      return false;
    }
    // Sem provedor, a vaga continua pendente para quando houver um.
    if (!this.ai.isConfigured) return false;

    try {
      const { data, ...provenance } = await this.ai.generateStructured({
        operation: 'JOB_EXTRACTION',
        schemaName: 'job_extraction',
        schema: jobExtractionSchema,
        system: JOB_EXTRACTION_SYSTEM_PROMPT,
        prompt: buildJobExtractionPrompt(job),
      });
      return await this.save(jobId, contentHash, toJobAnalysis(data, job.title), provenance);
    } catch (error) {
      if (!(error instanceof AiError) || error.code !== 'AI_INVALID_RESPONSE') throw error;
      await this.markFailed(jobId, contentHash);
      return false;
    }
  }

  private async save(
    jobId: string,
    contentHash: string,
    analysis: JobAnalysis,
    provenance: Provenance,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      // O texto mudou durante a chamada: o resultado já nasceu velho.
      const { count } = await tx.job.updateMany({
        where: { id: jobId, contentHash },
        data: { extractionStatus: 'COMPLETED', extractionFailedHash: null },
      });
      if (count === 0) return false;

      const data = {
        ...toAnalysisColumns(analysis),
        ...provenance,
        contentHash,
        promptVersion: JOB_EXTRACTION_PROMPT_VERSION,
      };
      await tx.jobAnalysis.upsert({
        where: { jobId },
        create: { ...data, jobId },
        update: data,
      });
      return true;
    });
  }

  /** "Falha na análise": uma análise de texto antigo deixaria o feed enganoso. */
  private async markFailed(jobId: string, contentHash: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.job.updateMany({
        where: { id: jobId, contentHash },
        data: { extractionStatus: 'FAILED', extractionFailedHash: contentHash },
      });
      if (count === 0) return;
      await tx.jobAnalysis.deleteMany({ where: { jobId } });
      await tx.match.deleteMany({ where: { jobId, dismissedAt: null } });
    });
  }

  private async setStatus(
    jobId: string,
    contentHash: string,
    extractionStatus: 'COMPLETED' | 'FAILED',
  ): Promise<void> {
    await this.prisma.job.updateMany({
      where: { id: jobId, contentHash, extractionStatus: { not: extractionStatus } },
      data: { extractionStatus },
    });
  }
}
