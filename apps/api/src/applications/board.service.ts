import { HttpStatus, Injectable } from '@nestjs/common';
import type {
  ApplicationCard,
  ApplicationDetail,
  Board,
  MoveApplicationInput,
  UpdateApplicationInput,
} from '@radar/shared';

import { ApiException } from '../common/errors/api.exception';
import type { Application, Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { insertAt, stageChange } from './application-rules';
import { CARD_INCLUDE, DETAIL_INCLUDE, toCard, toDetail } from './application.mapper';
import { currentResumeId, withBoardLock } from './board-transaction';

/** O kanban de candidaturas. */
@Injectable()
export class BoardService {
  constructor(private readonly prisma: PrismaService) {}

  /** Um quadro pessoal é pequeno: vem inteiro, já na ordem das colunas. */
  async list(userId: string): Promise<Board> {
    const rows = await this.prisma.application.findMany({
      where: { userId },
      orderBy: [{ stage: 'asc' }, { position: 'asc' }, { createdAt: 'asc' }],
      include: CARD_INCLUDE,
    });
    const now = new Date();
    return { items: rows.map((row) => toCard(row, now)) };
  }

  async get(userId: string, id: string): Promise<ApplicationDetail> {
    const row = await this.prisma.application.findFirst({
      where: { id, userId },
      include: DETAIL_INCLUDE,
    });
    if (!row) throw this.notFound();
    return toDetail(row);
  }

  async update(
    userId: string,
    id: string,
    input: UpdateApplicationInput,
  ): Promise<ApplicationDetail> {
    await withBoardLock(this.prisma, userId, async (tx) => {
      const current = await this.findOwned(tx, userId, id);
      if (input.closedReason && current.stage !== 'CLOSED') {
        throw this.invalid('O motivo de encerramento só vale para candidaturas encerradas');
      }
      if (input.resumeVersionId) {
        const usable = await tx.resumeVersion.count({
          where: { id: input.resumeVersionId, userId, status: 'CONFIRMED' },
        });
        if (!usable) throw this.invalid('Escolha uma versão confirmada do seu currículo');
      }
      await tx.application.update({ where: { id }, data: input });
    });
    return this.get(userId, id);
  }

  /** Muda o cartão de coluna ou de posição. Só a troca de coluna gera histórico. */
  async move(
    userId: string,
    id: string,
    { stage, position }: MoveApplicationInput,
  ): Promise<ApplicationCard> {
    return withBoardLock(this.prisma, userId, async (tx) => {
      const current = await this.findOwned(tx, userId, id);
      const changedStage = current.stage !== stage;

      if (changedStage) {
        const change = stageChange(current, stage);
        const resumeVersionId =
          // Acabou de ser enviada e ninguém disse qual currículo: presume o base.
          change.appliedAt && !current.appliedAt && !current.resumeVersionId
            ? await currentResumeId(tx, userId)
            : undefined;

        await tx.application.update({
          where: { id },
          data: {
            ...change,
            resumeVersionId,
            events: { create: { fromStage: current.stage, toStage: stage } },
          },
        });
      }

      const target = await this.columnIds(tx, userId, stage);
      await this.renumber(tx, insertAt(target, id, position));
      // Fecha o buraco deixado na coluna de origem.
      if (changedStage) {
        await this.renumber(tx, await this.columnIds(tx, userId, current.stage));
      }

      const row = await tx.application.findUniqueOrThrow({
        where: { id },
        include: CARD_INCLUDE,
      });
      return toCard(row);
    });
  }

  /** Registra que a pessoa cobrou um retorno: a sugestão some por mais um período. */
  async registerFollowUp(userId: string, id: string): Promise<ApplicationDetail> {
    const { count } = await this.prisma.application.updateMany({
      where: { id, userId, stage: 'APPLIED' },
      data: { followedUpAt: new Date() },
    });
    if (!count) {
      await this.findOwned(this.prisma, userId, id);
      throw new ApiException(
        HttpStatus.CONFLICT,
        'INVALID_APPLICATION_UPDATE',
        'O follow-up vale para candidaturas aguardando resposta',
      );
    }
    return this.get(userId, id);
  }

  /** Tira o cartão do quadro, junto com o histórico dele. */
  async remove(userId: string, id: string): Promise<void> {
    await withBoardLock(this.prisma, userId, async (tx) => {
      const current = await this.findOwned(tx, userId, id);
      await tx.application.delete({ where: { id } });
      await this.renumber(tx, await this.columnIds(tx, userId, current.stage));
    });
  }

  private async findOwned(
    tx: Prisma.TransactionClient,
    userId: string,
    id: string,
  ): Promise<Application> {
    const row = await tx.application.findFirst({ where: { id, userId } });
    if (!row) throw this.notFound();
    return row;
  }

  private async columnIds(
    tx: Prisma.TransactionClient,
    userId: string,
    stage: Application['stage'],
  ): Promise<string[]> {
    const rows = await tx.application.findMany({
      where: { userId, stage },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
      select: { id: true },
    });
    return rows.map((row) => row.id);
  }

  private async renumber(tx: Prisma.TransactionClient, ids: string[]): Promise<void> {
    for (const [position, id] of ids.entries()) {
      // A condição evita reescrever (e mudar a data de) quem não se moveu.
      await tx.application.updateMany({
        where: { id, position: { not: position } },
        data: { position },
      });
    }
  }

  private notFound(): ApiException {
    return new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Candidatura não encontrada');
  }

  private invalid(message: string): ApiException {
    return new ApiException(HttpStatus.BAD_REQUEST, 'INVALID_APPLICATION_UPDATE', message);
  }
}
