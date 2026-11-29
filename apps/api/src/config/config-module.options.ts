import type { ConfigModuleOptions } from '@nestjs/config';

import { validateEnv } from './env';

export const configModuleOptions: ConfigModuleOptions = {
  isGlobal: true,
  cache: true,
  // Relativo a apps/api: .env local (opcional) e o .env da raiz do monorepo.
  envFilePath: ['.env', '../../.env'],
  validate: validateEnv,
  // Só valem os valores validados. Sem isto, `CHAVE=` voltaria do process.env como
  // texto vazio em vez de ausente.
  skipProcessEnv: true,
};
