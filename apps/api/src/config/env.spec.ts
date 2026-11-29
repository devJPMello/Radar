import { validateEnv } from './env';

const valid = {
  DATABASE_URL: 'postgresql://user:s3cret@localhost:5450/radar',
  REDIS_URL: 'redis://localhost:6390',
  JWT_ACCESS_SECRET: 'x'.repeat(32),
};

describe('validateEnv', () => {
  it('aplica os padrões e converte números', () => {
    expect(validateEnv(valid)).toMatchObject({
      NODE_ENV: 'development',
      PORT: 3333,
      AI_PROVIDER: 'none',
      COOKIE_SAME_SITE: 'strict',
      TRUST_PROXY_HOPS: 0,
      API_PUBLIC_PATH: '',
    });
    expect(validateEnv({ ...valid, PORT: '4000' }).PORT).toBe(4000);
  });

  it('valida o prefixo público da API', () => {
    for (const path of ['', '/api', '/radar/api']) {
      expect(validateEnv({ ...valid, API_PUBLIC_PATH: path }).API_PUBLIC_PATH).toBe(path);
    }
    for (const path of ['api', '/api/', '/', 'https://api.test', '/api;Secure']) {
      expect(() => validateEnv({ ...valid, API_PUBLIC_PATH: path })).toThrow('API_PUBLIC_PATH');
    }
  });

  it.each(['DATABASE_URL', 'REDIS_URL', 'JWT_ACCESS_SECRET'])('exige %s', (key) => {
    expect(() => validateEnv({ ...valid, [key]: undefined })).toThrow(key);
  });

  it('rejeita valores inválidos sem vazá-los na mensagem', () => {
    const invalid = { ...valid, DATABASE_URL: 'mysql://user:s3cret@localhost/radar' };
    expect(() => validateEnv(invalid)).toThrow(/DATABASE_URL/);
    expect(() => validateEnv(invalid)).not.toThrow(/s3cret/);
  });

  it.each([
    ['openai', 'OPENAI_API_KEY'],
    ['gemini', 'GEMINI_API_KEY'],
  ])('exige a chave quando o provedor é %s', (provider, key) => {
    expect(() => validateEnv({ ...valid, AI_PROVIDER: provider, [key]: '' })).toThrow(key);
    expect(() => validateEnv({ ...valid, AI_PROVIDER: provider, [key]: 'k' })).not.toThrow();
  });

  it('recusa o segredo de desenvolvimento em produção', () => {
    const env = { ...valid, JWT_ACCESS_SECRET: `dev-only-${'x'.repeat(32)}` };
    expect(() => validateEnv(env)).not.toThrow();
    expect(() => validateEnv({ ...env, NODE_ENV: 'production' })).toThrow(/JWT_ACCESS_SECRET/);
  });
});
