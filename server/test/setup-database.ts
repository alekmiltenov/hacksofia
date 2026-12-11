import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { loadEnvFile } from 'node:process';

export default function setup() {
  const envFile = new URL('../../.env', import.meta.url);
  if (existsSync(envFile)) {
    loadEnvFile(envFile);
  }

  const testDatabase = URL.parse(process.env.TEST_DATABASE_URL ?? '');
  if (
    !testDatabase ||
    !['postgresql:', 'postgres:'].includes(testDatabase.protocol)
  ) {
    throw new Error(
      'Set TEST_DATABASE_URL to a PostgreSQL URL for the test database.',
    );
  }

  const testPath = testDatabase.pathname.replace(/^\/+|\/+$/g, '');
  const testName = decodeURIComponent(testPath);
  const devDatabase = URL.parse(process.env.DATABASE_URL ?? '');
  const devName = decodeURIComponent(
    devDatabase?.pathname.replace(/^\/+|\/+$/g, '') ||
      devDatabase?.username ||
      '',
  );
  if (
    !testName ||
    testName.includes('/') ||
    devName.includes('/') ||
    testName === 'hacksofia' ||
    testName === devName
  ) {
    throw new Error(
      'TEST_DATABASE_URL must name a database separate from the development database.',
    );
  }

  const prismaCli = createRequire(import.meta.url).resolve(
    'prisma/build/index.js',
  );
  testDatabase.pathname = '/' + testPath;
  execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
    cwd: new URL('..', import.meta.url),
    env: { ...process.env, DATABASE_URL: testDatabase.href },
    stdio: 'inherit',
  });
  process.env.DATABASE_URL = testDatabase.href;
}
