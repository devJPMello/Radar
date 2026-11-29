const { execSync } = require('node:child_process');
const { resolve } = require('node:path');

const { testDatabaseUrl } = require('./test-urls');

/** Aplica as migrações no banco de teste antes da suíte. */
module.exports = () => {
  execSync('pnpm exec prisma migrate deploy', {
    cwd: resolve(__dirname, '..'),
    env: { ...process.env, DATABASE_URL: testDatabaseUrl() },
    stdio: 'inherit',
  });
};
