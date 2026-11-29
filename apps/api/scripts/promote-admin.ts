/**
 * Concede o papel de administrador a uma conta existente:
 *   pnpm admin:promote pessoa@exemplo.com
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient } from '../src/generated/prisma/client';

const envFile = resolve(__dirname, '../../../.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

async function main(): Promise<void> {
  const email = process.argv.at(-1)?.trim().toLowerCase();
  if (!email?.includes('@')) throw new Error('Uso: pnpm admin:promote <e-mail>');

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });
  try {
    const { count } = await prisma.user.updateMany({ where: { email }, data: { role: 'ADMIN' } });
    if (!count) throw new Error('Nenhuma conta com este e-mail. Cadastre-se primeiro.');
    process.stdout.write(`${email} agora é administrador. Entre de novo para valer na API.\n`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
