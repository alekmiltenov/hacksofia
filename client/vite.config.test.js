// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import getConfig from './vite.config.js';

afterEach(() => vi.unstubAllEnvs());

it('refuses a build on Render without the Turnstile site key', () => {
  vi.stubEnv('RENDER', 'true');
  vi.stubEnv('VITE_TURNSTILE_SITE_KEY', '');
  expect(() => getConfig({ mode: 'production' })).toThrow('VITE_TURNSTILE_SITE_KEY');

  vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'a-site-key');
  expect(() => getConfig({ mode: 'production' })).not.toThrow();
});
