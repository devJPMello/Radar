import { HttpStatus, Injectable } from '@nestjs/common';
import { type ResumeContent, resumeContentSchema, type ResumeVersionRef } from '@radar/shared';

import { ApiException } from '../common/errors/api.exception';
import type { Job, JobAnalysis, ResumeVersion } from '../generated/prisma/client';
import { visibleTo } from '../jobs/job.mapper';
import { PrismaService } from '../prisma/prisma.service';
import type { ResumeJobContext } from './ai-context';
import { createVerifier } from './integrity/verify-resume';
import { ResumeVersionsService } from './resume-versions.service';

export type AnalyzedJob = Job & { analysis: JobAnalysis | null };

export const toVersionRef = ({ id, version, kind }: ResumeVersionRef): ResumeVersionRef => ({
  id,
  version,
  kind,
});

export const readContent = (row: Pick<ResumeVersion, 'content'>): ResumeContent =>
  resumeContentSchema.parse(row.content);

/** Reúne a vaga, o currículo e o perfil usados para analisar, ajustar e escrever. */
@Injectable()
export class ResumeContextService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly versions: ResumeVersionsService,
  ) {}

  /** 404 também para a vaga que outra pessoa cadastrou. */
  async findJob(userId: string, jobId: string): Promise<AnalyzedJob> {
    const job = await this.prisma.job.findFirst({
      where: { id: jobId, ...visibleTo(userId) },
      include: { analysis: true },
    });
    if (!job) throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Vaga não encontrada');
    return job;
  }

  /** A versão confirmada pedida ou, sem pedido, o currículo base vigente. */
  async findVersion(userId: string, versionId?: string): Promise<ResumeVersion | null> {
    if (!versionId) return this.versions.findCurrentBase(userId);

    const row = await this.prisma.resumeVersion.findFirst({
      where: { id: versionId, userId, status: 'CONFIRMED' },
    });
    if (!row) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Currículo não encontrado');
    }
    return row;
  }

  async requireVersion(userId: string, versionId?: string): Promise<ResumeVersion> {
    const row = await this.findVersion(userId, versionId);
    if (row) return row;
    throw new ApiException(
      HttpStatus.CONFLICT,
      'RESUME_REQUIRED',
      'Confirme seu currículo base antes de comparar com uma vaga',
    );
  }

  async profileSkills(userId: string): Promise<string[]> {
    const profile = await this.prisma.profile.findUnique({
      where: { userId },
      select: { stack: true },
    });
    return profile?.stack ?? [];
  }

  context(
    job: AnalyzedJob,
    version: Pick<ResumeVersion, 'content'>,
    profileSkills: string[],
  ): ResumeJobContext {
    return {
      resume: readContent(version),
      profileSkills,
      job,
      requirements: [
        ...(job.analysis?.requiredRequirements ?? []),
        ...(job.analysis?.niceToHaveRequirements ?? []).map((item) => `(desejável) ${item}`),
      ],
    };
  }

  /** O verificador de um ajuste ou de uma carta: o currículo base é a verdade. */
  verifier(job: AnalyzedJob, base: Pick<ResumeVersion, 'content'>, profileSkills: string[]) {
    return createVerifier({
      base: readContent(base),
      profileSkills,
      jobTerms: job.analysis?.stack ?? [],
    });
  }
}
