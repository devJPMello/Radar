import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { defineConfig } from 'prisma/config';

// O .env fica na raiz do monorepo. Em CI e produção as variáveis já vêm do ambiente.
const envFile = resolve(__dirname, '../../.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'tsx prisma/seed.ts' },
  // `prisma generate` não precisa de banco, então a URL é opcional aqui.
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
