import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globalSetup: './test/setup-database.ts',
    setupFiles: './test/disconnect-database.ts',
  },
});
