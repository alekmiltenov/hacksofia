import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer as createHttpServer } from 'node:http';
import { createServer, type AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { createShutdownHandler } from './lib/shutdown.js';

const indexPath = fileURLToPath(new URL('./index.ts', import.meta.url));

const productionEnv = {
  DATABASE_URL: 'postgresql://localhost/hacksofia_test',
  BETTER_AUTH_URL: 'https://example.com',
  BETTER_AUTH_SECRET: 'test-only-hacksofia-auth-secret-1234',
  MASTER_ADMIN_EMAIL: 'admin@example.com',
  RESEND_API_KEY: 'test-only',
  EMAIL_FROM: 'notifications@example.com',
  TURNSTILE_SECRET_KEY: 'test-only',
};

function runStartup(env: NodeJS.ProcessEnv) {
  return spawnSync(process.execPath, ['--import', 'tsx', indexPath], {
    env,
    encoding: 'utf8',
    timeout: 5000,
  });
}

it.each(Object.keys(productionEnv))(
  'fails before loading the app when production lacks %s',
  (name) => {
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      ...productionEnv,
      NODE_ENV: 'production',
    };
    delete env[name];

    const startup = runStartup(env);

    expect(startup.status).toBe(1);
    expect(startup.stderr).toContain(
      `Missing required environment variables: ${name}.`,
    );
  },
);

it.each(['HackSofia <notifications@example.com>', 'notifications'])(
  'fails before loading the app when production has EMAIL_FROM "%s"',
  (sender) => {
    const startup = runStartup({
      ...process.env,
      ...productionEnv,
      NODE_ENV: 'production',
      EMAIL_FROM: sender,
    });

    expect(startup.status).toBe(1);
    expect(startup.stderr).toContain(
      'EMAIL_FROM must be only an email address',
    );
  },
);

it.each(['', '   '])(
  'treats empty or whitespace PORT (%j) as default 3000',
  (portValue) => {
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      ...productionEnv,
      NODE_ENV: 'production',
      PORT: portValue,
    };
    delete env.DATABASE_URL;

    const startup = runStartup(env);

    expect(startup.status).toBe(1);
    expect(startup.stderr).toContain(
      'Missing required environment variables: DATABASE_URL.',
    );
  },
);

it.each(['abc', '0', '70000', '-1'])(
  'fails before loading the app when PORT is invalid (%s)',
  (portValue) => {
    const startup = runStartup({
      ...process.env,
      NODE_ENV: 'development',
      PORT: portValue,
    });

    expect(startup.status).toBe(1);
    expect(startup.stderr).toContain(`Invalid PORT "${portValue}"`);
  },
);

describe('createShutdownHandler', () => {
  it('closes the server, disconnects the database, and exits with 0', async () => {
    const close = vi.fn((callback?: (err?: Error) => void) => callback?.());
    const disconnect = vi.fn().mockResolvedValue(undefined);
    const exit = vi.fn();

    const shutdown = createShutdownHandler({
      server: { close } as never,
      disconnect,
      exit,
    });

    shutdown();
    shutdown();
    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(0));

    expect(close).toHaveBeenCalledTimes(1);
    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it('does not wait for the next request on a connection that was busy', async () => {
    const server = createHttpServer((_req, res) => {
      setTimeout(() => res.end(), 100);
    });
    server.keepAliveTimeout = 120_000;
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const exit = vi.fn();
    const shutdown = createShutdownHandler({
      server,
      disconnect: vi.fn().mockResolvedValue(undefined),
      exit,
    });

    const { port } = server.address() as AddressInfo;
    const answer = fetch(`http://127.0.0.1:${port}`);
    await once(server, 'request');
    shutdown();

    expect((await answer).status).toBe(200);
    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(0), 4000);
  });

  it('exits with 1 when server.close fails', () => {
    const close = vi.fn((callback?: (err?: Error) => void) =>
      callback?.(new Error('close failed')),
    );
    const disconnect = vi.fn().mockResolvedValue(undefined);
    const exit = vi.fn();

    const shutdown = createShutdownHandler({
      server: { close } as never,
      disconnect,
      exit,
    });

    shutdown();

    expect(disconnect).not.toHaveBeenCalled();
    expect(exit).toHaveBeenCalledWith(1);
  });

  it('exits with 1 when database disconnect fails', async () => {
    const close = vi.fn((callback?: (err?: Error) => void) => callback?.());
    const disconnect = vi.fn().mockRejectedValue(new Error('db failed'));
    const exit = vi.fn();

    const shutdown = createShutdownHandler({
      server: { close } as never,
      disconnect,
      exit,
    });

    shutdown();
    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(1));
  });

  it('forces exit with 1 if shutdown hangs past the timeout', () => {
    vi.useFakeTimers();
    try {
      const close = vi.fn();
      const disconnect = vi.fn().mockResolvedValue(undefined);
      const exit = vi.fn();

      const shutdown = createShutdownHandler({
        server: { close, keepAliveTimeout: 0 },
        disconnect,
        exit,
        timeoutMs: 10_000,
      });

      shutdown();
      vi.advanceTimersByTime(10_000);

      expect(exit).toHaveBeenCalledWith(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      if (!address || typeof address === 'string') {
        probe.close(() => reject(new Error('Could not determine free port.')));
        return;
      }
      probe.close((err) => (err ? reject(err) : resolve(address.port)));
    });
  });
}

it.skipIf(process.platform === 'win32')(
  'shuts down gracefully on SIGTERM',
  async () => {
    const port = await getFreePort();
    const child = spawn(process.execPath, ['--import', 'tsx', indexPath], {
      env: {
        ...process.env,
        NODE_ENV: 'test',
        DATABASE_URL: process.env.TEST_DATABASE_URL,
        PORT: String(port),
      },
      stdio: 'ignore',
    });

    try {
      await vi.waitFor(
        async () => {
          const response = await fetch(`http://127.0.0.1:${port}/api/health`);
          expect(response.ok).toBe(true);
          expect(response.headers.get('keep-alive')).toBe('timeout=120');
        },
        { timeout: 5000, interval: 100 },
      );

      child.kill('SIGTERM');

      const exitCode = await new Promise<number | null>((resolve, reject) => {
        child.once('error', reject);
        child.once('exit', (code) => resolve(code));
      });
      expect(exitCode).toBe(0);
    } finally {
      if (child.exitCode === null) {
        child.kill('SIGKILL');
      }
    }
  },
);
