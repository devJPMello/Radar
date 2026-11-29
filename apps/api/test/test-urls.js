const { existsSync } = require('node:fs');
const { resolve } = require('node:path');

const envFile = resolve(__dirname, '../../../.env');

function required(name) {
  if (existsSync(envFile)) process.loadEnvFile(envFile);

  const value = process.env[name];
  if (!value) throw new Error(`Defina ${name} para rodar os testes e2e.`);
  return value;
}

/**
 * Os testes e2e apagam dados. Por isso só rodam contra um banco cujo nome
 * termine em "_test", nunca contra o banco de desenvolvimento.
 */
function testDatabaseUrl() {
  const url = required('TEST_DATABASE_URL');
  if (!new URL(url).pathname.endsWith('_test')) {
    throw new Error('TEST_DATABASE_URL precisa apontar para um banco terminado em "_test".');
  }
  return url;
}

const testRedisUrl = () => required('TEST_REDIS_URL');

module.exports = { testDatabaseUrl, testRedisUrl };
