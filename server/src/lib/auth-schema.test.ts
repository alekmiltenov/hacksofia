import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { db } from './db.js';

const id = randomUUID();
const user = { id, name: '', email: `${id}@example.com` };

afterEach(async () => {
  await db.user.deleteMany({ where: { id: { startsWith: id } } });
  await db.verification.deleteMany({ where: { id } });
});

describe('auth schema', () => {
  it('creates a participant before the profile is complete', async () => {
    const participant = await db.user.create({ data: user });

    expect(participant).toMatchObject({
      emailVerified: false,
      school: null,
      grade: null,
      skills: [],
      github: null,
      bio: null,
      tshirtSize: null,
      allergies: null,
      phone: null,
      locale: 'bg',
      role: 'participant',
    });
  });

  it('rejects uppercase and duplicate emails in PostgreSQL', async () => {
    const duplicate = { ...user, id: `${id}-duplicate` };

    await expect(
      db.user.create({ data: { ...user, email: user.email.toUpperCase() } }),
    ).rejects.toThrow(/user_email_lowercase/);
    await db.user.create({ data: user });
    await expect(db.user.create({ data: duplicate })).rejects.toMatchObject({
      code: 'P2002',
    });
  });

  it('enforces unique provider identities and session tokens and cascades user deletion', async () => {
    await db.user.create({ data: user });
    const other = await db.user.create({
      data: { ...user, id: `${id}-other`, email: `other-${user.email}` },
    });
    const session = { id, userId: id, token: id, expiresAt: new Date() };
    const account = { id, userId: id, providerId: 'google', accountId: id };
    await db.session.create({ data: session });
    await db.account.create({ data: account });

    await expect(
      db.session.create({
        data: { ...session, id: other.id, userId: other.id },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
    await expect(
      db.account.create({
        data: { ...account, id: other.id, userId: other.id },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
    await db.account.create({
      data: { ...account, id: other.id, userId: other.id, providerId: 'other' },
    });

    await db.user.delete({ where: { id } });

    expect(await db.session.findUnique({ where: { id } })).toBeNull();
    expect(await db.account.findUnique({ where: { id } })).toBeNull();
    expect(
      await db.account.findUnique({ where: { id: other.id } }),
    ).not.toBeNull();
  });

  it('stores verification records independently of users', async () => {
    const verification = {
      id,
      identifier: id,
      value: 'test',
      expiresAt: new Date(),
    };

    await db.verification.create({ data: verification });

    expect(
      await db.verification.findFirst({ where: { identifier: id } }),
    ).toMatchObject(verification);
  });

  it('allows one settings row with an unset registration deadline', async () => {
    await db.$transaction(async (transaction) => {
      const settings = await transaction.settings.create({ data: {} });

      expect(settings).toEqual({ id: 1, registrationDeadline: null });
      await transaction.settings.delete({ where: { id: settings.id } });
    });

    await expect(db.settings.create({ data: { id: 2 } })).rejects.toThrow(
      /Settings_singleton/,
    );
  });
});
