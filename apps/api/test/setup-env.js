const { testDatabaseUrl, testRedisUrl } = require('./test-urls');

// Valores explícitos têm prioridade sobre o .env, então os testes não usam chaves reais.
Object.assign(process.env, {
  NODE_ENV: 'test',
  DATABASE_URL: testDatabaseUrl(),
  REDIS_URL: testRedisUrl(),
  // Prefixo próprio por arquivo de teste: um não consome os jobs do outro.
  QUEUE_PREFIX: `radar-test-${require('node:crypto').randomUUID()}`,
  JWT_ACCESS_SECRET: 'test-secret-with-at-least-32-characters',
  AI_PROVIDER: 'none',
  GITHUB_TOKEN: '',
  SCORING_CONFIG_PATH: '',
  // Os testes nunca acessam as fontes reais.
  INGESTION_SCHEDULE_ENABLED: 'false',
  AI_DAILY_TOKEN_LIMIT: '100000',
  AUTH_RATE_LIMIT: '1000',
  COOKIE_SAME_SITE: 'strict',
  WEB_ORIGIN: 'http://localhost:5173',
  LOG_LEVEL: 'silent',
});
