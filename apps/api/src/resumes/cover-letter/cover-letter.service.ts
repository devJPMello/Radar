import { HttpStatus, Injectable } from '@nestjs/common';
import { type CoverLetter, type CoverLetterState, violationSchema } from '@radar/shared';
import { z } from 'zod';

import { AiError } from '../../ai/ai.errors';
import { AiService } from '../../ai/ai.service';
import { ApiException } from '../../common/errors/api.exception';
import type { CoverLetter as CoverLetterRow, ResumeVersion } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { buildResumeJobPrompt } from '../ai-context';
import { assertAiAvailable } from '../ai-queue';
import { ResumeContextService, toVersionRef } from '../resume-context.service';
import { COVER_LETTER_PROMPT_VERSION, COVER_LETTER_SYSTEM_PROMPT } from './cover-letter.prompt';
import { filterLetter } from './filter-letter';

const letterSchema = z.object({ paragraphs: z.array(z.string()) });

const INCLUDE = { resumeVersion: { select: { id: true, version: true, kind: true } } } as const;

type LetterRow = CoverLetterRow & {
  resumeVersion: Pick<ResumeVersion, 'id' | 'version' | 'kind'>;
};

/** Carta de apresentação, sob a mesma regra do ajuste de currículo. */
@Injectable()
export class CoverLetterService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly context: ResumeContextService,
  ) {}

  async latest(userId: string, jobId: string): Promise<CoverLetterState> {
    await this.context.findJob(userId, jobId);
    const row = await this.prisma.coverLetter.findFirst({
      where: { userId, jobId },
      orderBy: { createdAt: 'desc' },
      include: INCLUDE,
    });
    return { aiAvailable: this.ai.isConfigured, coverLetter: row && toCoverLetter(row) };
  }

  /**
   * Escreve a carta a partir da versão pedida ou, sem pedido, do último ajuste
   * desta vaga (na falta dele, do currículo base).
   */
  async create(userId: string, jobId: string, versionId?: string): Promise<CoverLetter> {
    const job = await this.context.findJob(userId, jobId);
    const tailored = versionId
      ? null
      : await this.prisma.resumeVersion.findFirst({
          where: { userId, jobId, kind: 'TAILORED', status: 'CONFIRMED' },
          orderBy: { version: 'desc' },
          select: { id: true },
        });
    const version = await this.context.requireVersion(userId, versionId ?? tailored?.id);
    const base = await this.context.requireVersion(userId);
    assertAiAvailable(this.ai);

    const skills = await this.context.profileSkills(userId);
    const input = this.context.context(job, version, skills);
    const { data, ...provenance } = await this.ai
      .generateStructured({
        operation: 'COVER_LETTER',
        userId,
        schemaName: 'cover_letter',
        schema: letterSchema,
        system: COVER_LETTER_SYSTEM_PROMPT,
        prompt: `${buildResumeJobPrompt(input)}\n\nNome para a despedida: ${input.resume.basics.name ?? 'não informado'}`,
      })
      .catch((error: unknown) => {
        throw toHttpError(error);
      });

    // A verdade é o currículo base, mesmo quando a carta parte de uma versão ajustada.
    const verifier = this.context.verifier(job, base, skills);
    const { content, violations } = filterLetter(verifier, data.paragraphs, job);
    if (!content) {
      throw new ApiException(
        HttpStatus.BAD_GATEWAY,
        'AI_FAILED',
        'A carta gerada citava apenas itens que não estão no seu currículo. Tente novamente',
      );
    }

    const row = await this.prisma.coverLetter.create({
      data: {
        userId,
        jobId,
        resumeVersionId: version.id,
        content,
        violations,
        ...provenance,
        promptVersion: COVER_LETTER_PROMPT_VERSION,
      },
      include: INCLUDE,
    });
    return toCoverLetter(row);
  }
}

function toHttpError(error: unknown): unknown {
  if (!(error instanceof AiError)) return error;
  if (error.code === 'AI_DAILY_LIMIT_REACHED') {
    return new ApiException(
      HttpStatus.SERVICE_UNAVAILABLE,
      'AI_DAILY_LIMIT_REACHED',
      'O limite diário de uso da IA foi atingido. Tente amanhã',
    );
  }
  return new ApiException(
    HttpStatus.BAD_GATEWAY,
    'AI_FAILED',
    'A IA não respondeu como esperado. Tente novamente',
  );
}

function toCoverLetter(row: LetterRow): CoverLetter {
  return {
    id: row.id,
    jobId: row.jobId,
    resumeVersion: toVersionRef(row.resumeVersion),
    content: row.content,
    violations: violationSchema.array().parse(row.violations),
    createdAt: row.createdAt.toISOString(),
  };
}
