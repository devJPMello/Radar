/**
 * Dados de demonstração, para explorar o Radar sem chave de IA.
 * Pode ser executado várias vezes sem duplicar nada.
 */
import { PrismaPg } from '@prisma/adapter-pg';
import { preferencesSchema, resumeContentSchema } from '@radar/shared';

import { hashPassword } from '../src/auth/password';
import { contentHash } from '../src/common/hash';
import { PrismaClient } from '../src/generated/prisma/client';
import { MatchingService } from '../src/matching/matching.service';
import { loadScoringConfig } from '../src/matching/scoring/scoring-config';
import type { PrismaService } from '../src/prisma/prisma.service';
import { demoPreferences, demoResume } from './seed-data/demo-resume';
import { seedDemoAgenda } from './seed-data/seed-demo-agenda';
import { seedDemoApplications } from './seed-data/seed-demo-applications';
import { seedDemoJobs } from './seed-data/seed-demo-jobs';
import { seedDemoTailoring } from './seed-data/seed-demo-tailoring';

// Credenciais públicas, documentadas no README: valem só para a conta de demonstração.
const DEMO_USER = {
  email: 'demo@radar.local',
  name: 'Conta de Demonstração',
  password: 'radar-demo-2026',
};

async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_SEED !== 'true') {
    throw new Error('Em produção, o seed exige ALLOW_DEMO_SEED=true.');
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });

  try {
    const user = await prisma.user.upsert({
      where: { email: DEMO_USER.email },
      update: {},
      create: {
        email: DEMO_USER.email,
        name: DEMO_USER.name,
        passwordHash: await hashPassword(DEMO_USER.password),
      },
    });

    const preferences = preferencesSchema.parse(demoPreferences);
    await prisma.profile.upsert({
      where: { userId: user.id },
      update: {},
      create: { userId: user.id, ...preferences },
    });

    const hasResume = await prisma.resumeVersion.count({ where: { userId: user.id } });
    if (!hasResume) {
      const content = resumeContentSchema.parse(demoResume);
      await prisma.resumeVersion.create({
        data: {
          userId: user.id,
          version: 1,
          kind: 'BASE',
          status: 'CONFIRMED',
          confirmedAt: new Date(),
          content,
          contentHash: contentHash(content),
        },
      });
    }

    await seedDemoJobs(prisma);
    // O feed fica pronto mesmo antes de a API subir.
    const matching = new MatchingService(prisma as unknown as PrismaService, loadScoringConfig());
    await matching.matchUser(user.id);
    await seedDemoApplications(prisma, user.id);
    await seedDemoTailoring(prisma, user.id);
    await seedDemoAgenda(prisma, user.id);

    process.stdout.write(`Seed concluído. Conta de demonstração: ${DEMO_USER.email}\n`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
