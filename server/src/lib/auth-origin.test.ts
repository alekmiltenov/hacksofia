import { afterEach, beforeEach, expect, it, vi } from 'vitest';

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllEnvs());

it('accepts the documented localhost origin in development', async () => {
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('BETTER_AUTH_URL', 'http://localhost:3000');

  await expect(import('./auth-origin.js')).resolves.toMatchObject({
    authOrigin: 'http://localhost:3000',
  });
});

it.each(['http://localhost:3000', 'http://hacksofia.example'])(
  'requires HTTPS in production for %s',
  async (url) => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('BETTER_AUTH_URL', url);

    await expect(import('./auth-origin.js')).rejects.toThrow(
      'BETTER_AUTH_URL must use HTTPS in production.',
    );
  },
);
