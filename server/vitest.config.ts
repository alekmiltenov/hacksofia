import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globalSetup: './test/setup-database.ts',
    setupFiles: './test/disconnect-database.ts',
    // The registration deadline is shared across all database fixtures.
    fileParallelism: false,
    env: {
      BETTER_AUTH_URL: 'https://hacksofia.example',
      BETTER_AUTH_SECRET: 'test-only-hacksofia-auth-secret-1234',
      MASTER_ADMIN_EMAIL: ' MASTER@Example.COM ',
    },
  },
});
