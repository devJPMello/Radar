import { HttpStatus, Injectable } from '@nestjs/common';
import type { ApplicationStage, JobApplication } from '@radar/shared';

import { ApiException } from '../common/errors/api.exception';
import type { Prisma } from '../generated/prisma/client';
import { toJobApplication, visibleTo } from '../jobs/job.mapper';
import { PrismaService } from '../prisma/prisma.service';
import { stageChange } from './application-rules';
import { currentResumeId, endOfColumn, withBoardLock } from './board-transaction';

const SELECT = { id: true, stage: true, appliedAt: true } as const;

/** Ações da pessoa sobre uma vaga: salvar, candidatar-se e descartar. */
@Injectable()
export class ApplicationsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Coloca a vaga na coluna "salva". Repetir não muda uma candidatura existente. */
  async save(userId: string, jobId: string): Promise<JobApplication> {
    return withBoardLock(this.prisma, userId, async (tx) => {
      await this.assertVisible(tx, userId, jobId);
      // Salvar desfaz um descarte anterior.
      await this.setDismissed(tx, userId, jobId, null);

      const current = await tx.application.findUnique({
        where: { userId_jobId: { userId, jobId } },
        select: SELECT,
      });
      return toJobApplication(current ?? (await this.create(tx, userId, jobId, 'SAVED')));
    });
  }

  /**
   * Marca como candidatado. Uma candidatura que já avançou (entrevista, teste…)
   * continua onde está.
   */
  async markApplied(userId: string, jobId: string): Promise<JobApplication> {
    return withBoardLock(this.prisma, userId, async (tx) => {
      await this.assertVisible(tx, userId, jobId);
      await this.setDismissed(tx, userId, jobId, null);

      const current = await tx.application.findUnique({
        where: { userId_jobId: { userId, jobId } },
        select: SELECT,
      });
      if (!current) {
        return toJobApplication(await this.create(tx, userId, jobId, 'APPLIED'));
      }
      if (current.stage !== 'SAVED') return toJobApplication(current);

      const { resumeVersionId } = await tx.application.findUniqueOrThrow({
        where: { id: current.id },
        select: { resumeVersionId: true },
      });
      const moved = await tx.application.update({
        where: { id: current.id },
        data: {
          ...stageChange(current, 'APPLIED'),
          position: await endOfColumn(tx, userId, 'APPLIED'),
          resumeVersionId: resumeVersionId ?? (await currentResumeId(tx, userId)),
          events: { create: { fromStage: 'SAVED', toStage: 'APPLIED' } },
        },
        select: SELECT,
      });
      return toJobApplication(moved);
    });
  }

  /** Remove uma vaga salva. Candidaturas em andamento são mantidas. */
  async unsave(userId: string, jobId: string): Promise<void> {
    await withBoardLock(this.prisma, userId, (tx) => this.removeSaved(tx, userId, jobId));
  }

  async dismiss(userId: string, jobId: string): Promise<void> {
    await withBoardLock(this.prisma, userId, async (tx) => {
      await this.assertVisible(tx, userId, jobId);
      await this.removeSaved(tx, userId, jobId);
      if ((await this.setDismissed(tx, userId, jobId, new Date())) === 0) {
        throw new ApiException(
          HttpStatus.NOT_FOUND,
          'NOT_FOUND',
          'Esta vaga ainda não está no seu feed',
        );
      }
    });
  }

  async restore(userId: string, jobId: string): Promise<void> {
    await this.setDismissed(this.prisma, userId, jobId, null);
  }

  private async removeSaved(
    tx: Prisma.TransactionClient,
    userId: string,
    jobId: string,
  ): Promise<void> {
    const current = await tx.application.findUnique({
      where: { userId_jobId: { userId, jobId } },
      select: { id: true, stage: true },
    });
    if (!current) return;
    if (current.stage !== 'SAVED') {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'APPLICATION_IN_PROGRESS',
        'Esta vaga tem uma candidatura em andamento',
      );
    }
    await tx.application.delete({ where: { id: current.id } });
  }

  private async create(
    tx: Prisma.TransactionClient,
    userId: string,
    jobId: string,
    stage: ApplicationStage,
  ) {
    return tx.application.create({
      data: {
        userId,
        jobId,
        stage,
        position: await endOfColumn(tx, userId, stage),
        appliedAt: stage === 'APPLIED' ? new Date() : null,
        resumeVersionId: stage === 'APPLIED' ? await currentResumeId(tx, userId) : null,
        // Todo movimento de etapa fica registrado, inclusive o primeiro.
        events: { create: { toStage: stage } },
      },
      select: SELECT,
    });
  }

  private async setDismissed(
    tx: Prisma.TransactionClient,
    userId: string,
    jobId: string,
    dismissedAt: Date | null,
  ): Promise<number> {
    const { count } = await tx.match.updateMany({
      where: { userId, jobId },
      data: { dismissedAt },
    });
    return count;
  }

  private async assertVisible(
    tx: Prisma.TransactionClient,
    userId: string,
    jobId: string,
  ): Promise<void> {
    const count = await tx.job.count({ where: { id: jobId, ...visibleTo(userId) } });
    if (!count) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Vaga não encontrada');
    }
  }
}
