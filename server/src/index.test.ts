import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const productionEnv = {
  DATABASE_URL: 'postgresql://localhost/hacksofia_test',
  BETTER_AUTH_URL: 'https://example.com',
  BETTER_AUTH_SECRET: 'test-only-hacksofia-auth-secret-1234',
  MASTER_ADMIN_EMAIL: 'admin@example.com',
  RESEND_API_KEY: 'test-only',
  EMAIL_FROM: 'notifications@example.com',
  TURNSTILE_SECRET_KEY: 'test-only',
};

it.each(Object.keys(productionEnv))(
  'fails before loading the app when production lacks %s',
  (name) => {
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      ...productionEnv,
      NODE_ENV: 'production',
    };
    delete env[name];

    const startup = spawnSync(
      process.execPath,
      [
        '--import',
        'tsx',
        fileURLToPath(new URL('./index.ts', import.meta.url)),
      ],
      { env, encoding: 'utf8', timeout: 5000 },
    );

    expect(startup.status).toBe(1);
    expect(startup.stderr).toContain(
      `Missing required environment variables: ${name}.`,
    );
  },
);
