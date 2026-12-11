import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { loadEnvFile } from 'node:process';

export default function setup() {
  const envFile = new URL('../../.env', import.meta.url);
  if (existsSync(envFile)) {
    loadEnvFile(envFile);
  }

  const testUrl = process.env.TEST_DATABASE_URL;
  const testDatabase = URL.parse(testUrl ?? '');
  if (
    !testUrl ||
    !testDatabase ||
    !['postgresql:', 'postgres:'].includes(testDatabase.protocol)
  ) {
    throw new Error(
      'Set TEST_DATABASE_URL to a PostgreSQL URL for the test database.',
    );
  }

  const testName = decodeURIComponent(testDatabase.pathname.slice(1));
  const devDatabase = URL.parse(process.env.DATABASE_URL ?? '');
  const devName = decodeURIComponent(
    devDatabase?.pathname.slice(1) || devDatabase?.username || '',
  );
  if (!testName || testName === 'hacksofia' || testName === devName) {
    throw new Error(
      'TEST_DATABASE_URL must name a database separate from the development database.',
    );
  }

  const prismaCli = createRequire(import.meta.url).resolve(
    'prisma/build/index.js',
  );
  execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: testUrl },
    stdio: 'inherit',
  });
  process.env.DATABASE_URL = testUrl;
}
