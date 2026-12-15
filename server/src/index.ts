import { z } from 'zod';

function parsePort(rawPort: string | undefined): number {
  const trimmed = rawPort?.trim();
  if (!trimmed) {
    return 3000;
  }
  if (/^\d+$/.test(trimmed)) {
    const port = Number(trimmed);
    if (port >= 1 && port <= 65535) {
      return port;
    }
  }
  process.stderr.write(
    `Invalid PORT "${rawPort}": must be an integer between 1 and 65535.\n`,
  );
  process.exit(1);
}

const port = parsePort(process.env.PORT);

if (process.env.NODE_ENV === 'production') {
  const requiredVariables = [
    'DATABASE_URL',
    'BETTER_AUTH_URL',
    'BETTER_AUTH_SECRET',
    'MASTER_ADMIN_EMAIL',
    'RESEND_API_KEY',
    'EMAIL_FROM',
    'TURNSTILE_SECRET_KEY',
  ];
  const missingVariables = requiredVariables.filter(
    (name) => !process.env[name]?.trim(),
  );
  if (missingVariables.length) {
    throw new Error(
      `Missing required environment variables: ${missingVariables.join(', ')}.`,
    );
  }
  if (!z.email().safeParse(process.env.EMAIL_FROM).success) {
    throw new Error(
      'EMAIL_FROM must be only an email address, such as notifications@example.com. The emails add the name HackSofia.',
    );
  }
}

const [
  { app },
  { db, googleSignInDb, healthDb },
  { createShutdownHandler },
  { startSnapshotTimer },
] = await Promise.all([
  import('./app.js'),
  import('./lib/db.js'),
  import('./lib/shutdown.js'),
  import('./services/repo-snapshot.js'),
]);

const server = app.listen(port);
// Render sends many requests over one connection. Node closes an idle one after
// 5 seconds, and a request that is already on its way then ends in a 502.
server.keepAliveTimeout = 120_000;
// Tests that start the server must not call GitHub or touch snapshots.
if (process.env.NODE_ENV !== 'test') {
  startSnapshotTimer();
}
const shutdown = createShutdownHandler({
  server,
  async disconnect() {
    await Promise.all([
      db.$disconnect(),
      googleSignInDb.$disconnect(),
      healthDb.$disconnect(),
    ]);
  },
});

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
