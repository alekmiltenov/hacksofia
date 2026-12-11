import { execFileSync } from 'node:child_process';
import { afterEach, expect, it, vi } from 'vitest';
import setup from './setup-database.js';

vi.mock('node:child_process', () => ({ execFileSync: vi.fn() }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

it.each([
  ['local_dev', 'hacksofia/'],
  ['local_dev', 'local_dev/'],
  ['local_dev/', 'local_dev'],
  ['local_dev', 'local_dev/extra'],
])('rejects dev database aliases or ambiguous paths (%s, %s)', (dev, test) => {
  vi.stubEnv('DATABASE_URL', `postgresql://localhost/${dev}`);
  vi.stubEnv('TEST_DATABASE_URL', `postgresql://localhost/${test}`);

  expect(setup).toThrow('TEST_DATABASE_URL must name a database separate');
  expect(execFileSync).not.toHaveBeenCalled();
});

it('runs migrations from the server directory with the test database URL', () => {
  const testUrl = 'postgresql://localhost/hacksofia_test';
  vi.stubEnv('DATABASE_URL', 'postgresql://localhost/hacksofia');
  vi.stubEnv('TEST_DATABASE_URL', testUrl + '/');

  setup();

  expect(execFileSync).toHaveBeenCalledTimes(1);
  const [command, args, options] = vi.mocked(execFileSync).mock.calls[0] ?? [];
  expect(command).toBe(process.execPath);
  expect(args?.slice(1)).toEqual(['migrate', 'deploy']);
  expect(options).toMatchObject({
    cwd: new URL('..', import.meta.url),
    env: { DATABASE_URL: testUrl },
    stdio: 'inherit',
  });
  expect(process.env.DATABASE_URL).toBe(testUrl);
});
