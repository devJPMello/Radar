import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { Env } from '../config/env';
import { AI_PROVIDER } from './ai-provider';
import { createAiProvider } from './create-ai-provider';
import { AiService } from './ai.service';

@Module({
  providers: [
    {
      provide: AI_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        createAiProvider({
          AI_PROVIDER: config.get('AI_PROVIDER', { infer: true }),
          OPENAI_API_KEY: config.get('OPENAI_API_KEY', { infer: true }),
          GEMINI_API_KEY: config.get('GEMINI_API_KEY', { infer: true }),
          AI_TEXT_MODEL: config.get('AI_TEXT_MODEL', { infer: true }),
          AI_EMBEDDING_MODEL: config.get('AI_EMBEDDING_MODEL', { infer: true }),
        }),
    },
    AiService,
  ],
  exports: [AiService],
})
export class AiModule {}
