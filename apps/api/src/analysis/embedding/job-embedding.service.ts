import { Injectable } from '@nestjs/common';

import { AiService } from '../../ai/ai.service';
import { sha256 } from '../../common/hash';
import { PrismaService } from '../../prisma/prisma.service';
import { toAnalysisDto } from '../job-analysis.mapper';
import { buildJobEmbeddingText } from './job-embedding-text';

@Injectable()
export class JobEmbeddingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
  ) {}

  /** Etapa 4. Devolve verdadeiro quando o vetor da vaga mudou. */
  async embed(jobId: string): Promise<boolean> {
    const job = await this.prisma.job.findUnique({
      where: { id: jobId },
      include: { analysis: true },
    });
    if (!job?.analysis || job.closedAt || !this.ai.isConfigured) return false;

    const text = buildJobEmbeddingText(job.title, toAnalysisDto(job.analysis));
    const hash = sha256(text);
    const model = this.ai.embeddingModel;
    if (job.embeddingInputHash === hash && job.embeddingModel === model) return false;

    const { data } = await this.ai.embed({ text });
    // O Prisma não escreve colunas vector; o parâmetro continua protegido contra injeção.
    const updated = await this.prisma.$executeRaw`
      UPDATE jobs
      SET embedding = ${JSON.stringify(data)}::vector,
          embedding_model = ${model},
          embedding_input_hash = ${hash},
          updated_at = now()
      WHERE id = ${jobId}::uuid AND content_hash = ${job.contentHash}`;
    return updated > 0;
  }
}
