const { execSync } = require('node:child_process');

// Same server as development, but a separate database and Redis index
const databaseUrl = new URL(process.env.DATABASE_URL);
databaseUrl.pathname = '/relayforge_test';
const redisUrl = new URL(process.env.REDIS_URL);
redisUrl.pathname = '/1';

const env = {
  ...process.env,
  DATABASE_URL: databaseUrl.href,
  REDIS_URL: redisUrl.href,
  API_KEY: 'test-key',
};
const run = (command) => execSync(command, { env, stdio: 'inherit' });

try {
  run('npx prisma migrate deploy');
  run('npx jest --config jest.integration.config.js --runInBand');
} catch {
  process.exitCode = 1;
}