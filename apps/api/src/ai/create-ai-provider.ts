import type { Env } from '../config/env';
import type { AiProvider } from './ai-provider';
import { DisabledAiProvider } from './providers/disabled.provider';
import { GeminiProvider } from './providers/gemini.provider';
import { OpenAiProvider } from './providers/openai.provider';

type AiEnv = Pick<
  Env,
  'AI_PROVIDER' | 'OPENAI_API_KEY' | 'GEMINI_API_KEY' | 'AI_TEXT_MODEL' | 'AI_EMBEDDING_MODEL'
>;

/** Trocar de fornecedor é só mudar AI_PROVIDER; a validação do ambiente garante a chave. */
export function createAiProvider(env: AiEnv): AiProvider {
  switch (env.AI_PROVIDER) {
    case 'openai':
      return new OpenAiProvider(env.OPENAI_API_KEY!, env.AI_TEXT_MODEL, env.AI_EMBEDDING_MODEL);
    case 'gemini':
      return new GeminiProvider(env.GEMINI_API_KEY!, env.AI_TEXT_MODEL, env.AI_EMBEDDING_MODEL);
    case 'none':
      return new DisabledAiProvider();
  }
}
