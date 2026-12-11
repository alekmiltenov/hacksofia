import { randomUUID } from 'node:crypto';
import { makeSignature } from 'better-auth/crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { auth, getSession } from './auth.js';
import { db } from './db.js';

const domain = `${randomUUID()}.example.com`;
const email = `participant@${domain}`;
const user = { name: '', email, emailVerified: true };
const source = { method: 'test' } as const;

afterEach(async () => {
  await db.settings.deleteMany({ where: { id: 1 } });
  await db.user.deleteMany({ where: { email: { endsWith: domain } } });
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
    expect(settings).toEqual({ id: 1, registrationDeadline: null });
    await expect(db.settings.create({ data: { id: 2 } })).rejects.toThrow(
      /Settings_singleton/,
    );

    await expect(
      internalAdapter.createUser(user, source),
    ).resolves.toMatchObject({
      email,
    });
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
