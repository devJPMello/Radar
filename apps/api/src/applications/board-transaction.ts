import type { ApplicationStage } from '@radar/shared';

import type { Prisma } from '../generated/prisma/client';
import type { PrismaService } from '../prisma/prisma.service';

/** Uma alteração por vez em cada quadro, para as posições não colidirem. */
export async function lockBoard(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`board:${userId}`}, 0))`;
}

export function withBoardLock<T>(
  prisma: PrismaService,
  userId: string,
  work: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await lockBoard(tx, userId);
    return work(tx);
  });
}

/** Novos cartões entram no fim da coluna. */
export async function endOfColumn(
  tx: Prisma.TransactionClient,
  userId: string,
  stage: ApplicationStage,
): Promise<number> {
  const { _max } = await tx.application.aggregate({
    where: { userId, stage },
    _max: { position: true },
  });
  return (_max.position ?? -1) + 1;
}

/** A versão que se presume enviada: o currículo base vigente. */
export async function currentResumeId(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<string | null> {
  const base = await tx.resumeVersion.findFirst({
    where: { userId, kind: 'BASE', status: 'CONFIRMED' },
    orderBy: [{ confirmedAt: 'desc' }, { version: 'desc' }],
    select: { id: true },
  });
  return base?.id ?? null;
}
