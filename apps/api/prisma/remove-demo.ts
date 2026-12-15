/**
 * Remove a conta e as vagas de demonstração, criadas pelo seed. A senha da conta é pública, então
 * ela não pode sobrar em um ambiente que desligou a demonstração. Sem dados dela, não faz nada.
 */
import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient } from '../src/generated/prisma/client';

const DEMO_EMAIL = 'demo@radar.local';
const DEMO_SOURCE_KEY = 'demo';

async function main(): Promise<void> {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });

  try {
    await prisma.$transaction(async (tx) => {
      // Perfil, currículos, candidaturas e agenda saem em cascata.
      const users = await tx.user.deleteMany({ where: { email: DEMO_EMAIL } });

      const source = await tx.source.findUnique({ where: { key: DEMO_SOURCE_KEY } });
      let removedJobs = 0;
      if (source) {
        // Uma vaga que outra pessoa usou em uma candidatura ou em um currículo fica.
        const jobs = await tx.job.findMany({
          where: {
            postings: { some: { sourceId: source.id }, every: { sourceId: source.id } },
            applications: { none: {} },
            resumeVersions: { none: {} },
          },
          select: { id: true },
        });
        const ids = jobs.map((job) => job.id);
        await tx.jobPosting.deleteMany({ where: { sourceId: source.id, jobId: { in: ids } } });
        removedJobs = (await tx.job.deleteMany({ where: { id: { in: ids } } })).count;

        const left = await tx.jobPosting.count({ where: { sourceId: source.id } });
        if (!left) await tx.source.delete({ where: { id: source.id } });
      }

      if (users.count || removedJobs) {
        process.stdout.write(
          `Demonstração removida: ${users.count} conta, ${removedJobs} vagas fictícias.\n`,
        );
      }
    });
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
