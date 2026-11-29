import type { Prisma } from '../generated/prisma/client';
import { storedNormalizedSchema } from './stored-normalized';
import { toJobContent } from './job-content';

/**
 * Recalcula a vaga a partir das suas publicações:
 * - o conteúdo vem da publicação pública mais antiga (ou, sem ela, da manual);
 * - é pública se alguma publicação for pública;
 * - está fechada quando todas as publicações fecharam.
 */
export async function refreshJob(tx: Prisma.TransactionClient, jobId: string): Promise<void> {
  const job = await tx.job.findUnique({ where: { id: jobId }, select: { contentHash: true } });
  const postings = await tx.jobPosting.findMany({
    where: { jobId },
    orderBy: [{ firstSeenAt: 'asc' }, { id: 'asc' }],
    select: { normalized: true, submittedById: true, closedAt: true },
  });
  if (!job || !postings.length) return;

  const isPublic = postings.some((posting) => !posting.submittedById);
  const primary = postings
    // O texto colado por uma pessoa nunca substitui o de uma fonte pública.
    .filter((posting) => !isPublic || !posting.submittedById)
    .map((posting) => storedNormalizedSchema.safeParse(posting.normalized).data)
    .find((normalized) => normalized !== undefined);

  const closures = postings.map((posting) => posting.closedAt?.getTime());
  const closedAt = closures.every((time) => time !== undefined)
    ? new Date(Math.max(...closures))
    : null;

  const content = primary ? toJobContent(primary) : null;
  const textChanged = content !== null && content.contentHash !== job.contentHash;

  await tx.job.update({
    where: { id: jobId },
    data: {
      ...content,
      isPublic,
      closedAt,
      // Texto novo volta para a fila de extração (próxima etapa do pipeline).
      ...(textChanged ? { extractionStatus: 'PENDING' } : {}),
    },
  });
}
