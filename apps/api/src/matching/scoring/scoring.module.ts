import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { Env } from '../../config/env';
import { loadScoringConfig } from './scoring-config';

export const SCORING_CONFIG = Symbol('ScoringConfig');

/** Pesos e limites lidos na inicialização: configuração inválida impede a subida. */
@Global()
@Module({
  providers: [
    {
      provide: SCORING_CONFIG,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        loadScoringConfig(config.get('SCORING_CONFIG_PATH', { infer: true })),
    },
  ],
  exports: [SCORING_CONFIG],
})
export class ScoringModule {}
