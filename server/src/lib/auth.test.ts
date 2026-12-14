import { randomUUID } from 'node:crypto';
import { makeSignature } from 'better-auth/crypto';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { auth, getSession } from './auth.js';
import { db } from './db.js';

vi.mock('./db.js', async (importOriginal) => {
  const { PrismaPg } = await import('@prisma/adapter-pg');
  const { PrismaClient } = await import('../generated/prisma/client.js');
  return {
    ...(await importOriginal<typeof import('./db.js')>()),
    db: new PrismaClient({
      adapter: new PrismaPg({
        connectionString: process.env.DATABASE_URL,
        connectionTimeoutMillis: 2000,
        max: 1,
      }),
    }),
  };
});

const domain = `${randomUUID()}.example.com`;
const email = `participant@${domain}`;
const user = { name: '', email, emailVerified: true };
const source = { method: 'test' } as const;

afterEach(async () => {
  await db.settings.deleteMany({ where: { id: 1 } });
  await db.user.deleteMany({ where: { email: { endsWith: domain } } });
});

afterAll(async () => {
  await db.$disconnect();
});

describe('registration deadline', () => {
  it('allows registration with no settings row and normalizes email on creation', async () => {
    const { internalAdapter } = await auth.$context;
    await internalAdapter.createUser(
      { ...user, email: ` ${email.toUpperCase()} ` },
      source,
    );

    expect(await db.user.findUnique({ where: { email } })).toMatchObject({
      email,
      role: 'participant',
    });
  });

  it('allows registration with an unset deadline on the singleton settings row', async () => {
    const { internalAdapter } = await auth.$context;
    const settings = await db.settings.create({ data: {} });
    expect(settings).toMatchObject({ id: 1, registrationDeadline: null });
    await expect(db.settings.create({ data: { id: 2 } })).rejects.toThrow(
      /Settings_singleton/,
    );

    await expect(
      internalAdapter.createUser(user, source),
    ).resolves.toMatchObject({
      email,
    });
  });

  it('creates concurrent OAuth accounts using a one-connection pool', async () => {
    const { internalAdapter } = await auth.$context;
    const emails = [`first@${domain}`, `second@${domain}`];

    await Promise.all(
      emails.map((email) =>
        internalAdapter.createOAuthUser(
          { ...user, email },
          { accountId: email, providerId: 'google' },
        ),
      ),
    );

    await expect(
      db.account.count({ where: { accountId: { in: emails } } }),
    ).resolves.toBe(2);
  });

  it('allows new accounts until the cutoff and new sessions for existing users after it', async () => {
    const { authCookies, internalAdapter, secret } = await auth.$context;
    await db.settings.create({
      data: { registrationDeadline: new Date(Date.now() + 60_000) },
    });
    const existing = await internalAdapter.createUser(user, source);
    const current = await internalAdapter.createSession(existing.id);
    const signature = await makeSignature(current.token, secret);
    const cookie = `${authCookies.sessionToken.name}=${current.token}.${signature}`;
    await db.settings.update({
      where: { id: 1 },
      data: { registrationDeadline: new Date() },
    });

    const newEmail = `new@${domain}`;
    await expect(
      internalAdapter.createUser({ ...user, email: newEmail }, source),
    ).rejects.toMatchObject({
      statusCode: 409,
      body: { code: 'registration_closed' },
    });
    await expect(
      internalAdapter.createOAuthUser(
        { ...user, email: newEmail },
        {
          accountId: newEmail,
          providerId: 'google',
        },
      ),
    ).rejects.toMatchObject({ body: { code: 'registration_closed' } });
    expect(await db.user.findUnique({ where: { email: newEmail } })).toBeNull();
    expect(
      await db.account.findFirst({ where: { accountId: newEmail } }),
    ).toBeNull();

    await expect(getSession(cookie)).resolves.toMatchObject({
      user: { id: existing.id },
    });
    const returning = await internalAdapter.findUserByEmail(email);
    expect(returning?.user.id).toBe(existing.id);
    const session = await internalAdapter.createSession(existing.id);
    expect(
      await db.session.findUnique({ where: { id: session.id } }),
    ).toMatchObject({
      userId: existing.id,
    });
  });
});
