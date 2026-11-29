import { ConfigModule, ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';

import { configModuleOptions } from './config-module.options';

describe('configuração da aplicação', () => {
  const original = { ...process.env };
  afterEach(() => {
    process.env = { ...original };
  });

  it('trata variáveis vazias como ausentes e aplica os padrões', async () => {
    Object.assign(process.env, {
      DATABASE_URL: 'postgresql://user:pass@localhost:5450/radar',
      REDIS_URL: 'redis://localhost:6390',
      JWT_ACCESS_SECRET: 'x'.repeat(32),
      AI_TEXT_MODEL: '',
      AI_EMBEDDING_MODEL: '',
      SCORING_CONFIG_PATH: '',
    });
    delete process.env.AI_DAILY_TOKEN_LIMIT;

    const moduleRef = await Test.createTestingModule({
      imports: [await ConfigModule.forRoot({ ...configModuleOptions, ignoreEnvFile: true })],
    }).compile();
    const config = moduleRef.get(ConfigService);

    expect(config.get('AI_TEXT_MODEL')).toBeUndefined();
    expect(config.get('AI_EMBEDDING_MODEL')).toBeUndefined();
    expect(config.get('SCORING_CONFIG_PATH')).toBeUndefined();
    expect(config.get('AI_DAILY_TOKEN_LIMIT')).toBe(200_000);
  });
});
