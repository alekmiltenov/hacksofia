import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import {
  completeGoogle,
  confirmEmailLink,
  email,
  expectUser,
  masterEmail,
  requestEmailLink,
  sessionCookie,
  signInByEmail,
  subject,
} from '../../test/google-sign-in.js';
import { app } from '../app.js';
import { auth, authOrigin } from '../lib/auth.js';
import { db } from '../lib/db.js';

afterEach(async () => {
  await db.verification.deleteMany({ where: { value: { contains: subject } } });
});

it('requires a current session and a same-origin request with no inputs', async () => {
  await request(app).delete('/api/me').expect(401).expect(notLoggedIn);
  await deleteMe('invalid=invalid').expect(401).expect(notLoggedIn);

  const cookie = await signInByEmail(email);
  await request(app).delete('/api/me').set('Cookie', cookie).expect(403);
  await deleteMe(cookie).set('Origin', 'https://other.example').expect(403);
  await deleteMe(cookie).query({ userId: 'other' }).expect(400);
  await deleteMe(cookie).send({}).expect(400);
  await deleteMe(cookie).type('text').send('delete').expect(400);
  await deleteMe(cookie).type('json').send('{').expect(400);
  await expectUser(cookie, { email });

  await db.session.updateMany({
    where: { user: { email } },
    data: { expiresAt: new Date(0) },
  });
  await deleteMe(cookie).expect(401).expect(notLoggedIn);
});

it('protects the configured master admin even when the stored role is participant', async () => {
  const cookie = await signInByEmail(masterEmail);
  const master = await db.user.findUniqueOrThrow({
    where: { email: masterEmail },
  });
  expect(master.role).toBe('participant');
  await deleteMe(cookie)
    .expect(403)
    .expect(({ body }) => {
      expect(body).toMatchObject({ error: 'forbidden' });
    });
  await expectUser(cookie, { id: master.id, role: 'master_admin' });
});

it('deletes only the signed-in account and rejects old credentials after signup', async () => {
  const cookie = sessionCookie(await completeGoogle());
  const otherCookie = await signInByEmail(email);
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  await db.user.update({ where: { id: user.id }, data: { school: 'School' } });
  await db.waitingEmail.create({ data: { email } });
  const oldToken = await requestEmailLink(email);
  const otherEmail = `${subject}-other@gmail.com`;
  const unrelatedCookie = await signInByEmail(otherEmail);
  const unrelatedToken = await requestEmailLink(otherEmail);
  const records = [
    ['magic-link:substring', { type: 'magic-link', email: `other-${email}` }],
    ['magic-link:malformed', email],
    ['magic-link:other-type', { type: 'another-flow', email }],
    ['auth-state:unrelated', { type: 'magic-link', email }],
    [
      'magic-link:normalized',
      { type: 'magic-link', email: ` ${email.toUpperCase()} ` },
    ],
  ] as const;
  await db.verification.createMany({
    data: records.map(([kind, value]) => ({
      id: `${subject}:${kind}`,
      identifier: `${kind}:${subject}`,
      value: typeof value === 'string' ? value : JSON.stringify(value),
      expiresAt: new Date(Date.now() + 60_000),
    })),
  });

  await deleteMe(cookie)
    .expect(204)
    .expect('Cache-Control', 'no-store')
    .expect(
      'Set-Cookie',
      /^__Host-better-auth\.session_token=; Path=\/; Expires=.*; HttpOnly; Secure; SameSite=Lax$/,
    );
  expect(await db.user.findUnique({ where: { email } })).toBeNull();
  expect(await db.account.count({ where: { userId: user.id } })).toBe(0);
  expect(await db.session.count({ where: { userId: user.id } })).toBe(0);
  expect(await db.waitingEmail.count({ where: { email } })).toBe(0);
  expect(
    await db.verification.count({
      where: { id: `${subject}:magic-link:normalized` },
    }),
  ).toBe(0);
  const unrelatedIds = records
    .slice(0, -1)
    .map(([kind]) => `${subject}:${kind}`);
  expect(
    await db.verification.count({ where: { id: { in: unrelatedIds } } }),
  ).toBe(unrelatedIds.length);
  await expectUser(unrelatedCookie, { email: otherEmail });
  await confirmEmailLink(unrelatedToken).expect(204);
  await request(app)
    .get('/api/me')
    .set('Cookie', cookie)
    .expect(200, { user: null });
  await deleteMe(otherCookie).expect(401).expect(notLoggedIn);

  await db.settings.create({ data: { registrationDeadline: new Date() } });
  const closedToken = await requestEmailLink(email);
  await confirmEmailLink(closedToken).expect(409);
  await db.settings.delete({ where: { id: 1 } });
  for (const token of [oldToken, closedToken]) {
    await confirmEmailLink(token)
      .expect(400)
      .expect(({ body, headers }) => {
        expect(body).toMatchObject({ error: 'invalid_sign_in_link' });
        expect(headers['set-cookie']).toBeUndefined();
      });
  }
  const freshCookie = await signInByEmail(email);
  const freshUser = await db.user.findUniqueOrThrow({ where: { email } });
  expect(freshUser.id).not.toBe(user.id);
  await expectUser(freshCookie, { school: null });
  await confirmEmailLink(oldToken).expect(400);
  await deleteMe(cookie).expect(401).expect(notLoggedIn);
});

it('rolls back team and link cleanup if PostgreSQL rejects the user deletion', async () => {
  const cookie = sessionCookie(await completeGoogle());
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  const token = await requestEmailLink(email);
  const team = await db.$transaction(async (tx) => {
    const team = await tx.team.create({
      data: {
        name: 'Account rollback',
        leaderId: user.id,
        inviteToken: subject,
      },
    });
    await tx.user.update({ where: { id: user.id }, data: { teamId: team.id } });
    return team;
  });
  await db.$executeRaw`CREATE FUNCTION reject_test_account_deletion() RETURNS trigger
    LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'test account deletion failure'; END; $$`;
  try {
    await db.$executeRaw`CREATE TRIGGER reject_test_account_deletion AFTER DELETE ON "user"
      FOR EACH ROW EXECUTE FUNCTION reject_test_account_deletion()`;
    await deleteMe(cookie)
      .expect(500, {
        error: 'internal_error',
        message: 'An unexpected error occurred.',
      })
      .expect(({ headers }) => {
        expect(headers['set-cookie']).toBeUndefined();
      });
    await expectUser(cookie, { id: user.id });
    expect(await db.team.findUnique({ where: { id: team.id } })).toEqual(team);
    expect(await db.user.findUnique({ where: { id: user.id } })).toMatchObject({
      teamId: team.id,
    });
    expect(await db.account.count({ where: { userId: user.id } })).toBe(1);
    expect(await db.session.count({ where: { userId: user.id } })).toBe(1);
    await confirmEmailLink(token).expect(204);
  } finally {
    await db.$executeRaw`DROP FUNCTION reject_test_account_deletion() CASCADE`;
    await db.team.deleteMany({ where: { id: team.id } });
  }
});

it('deletion invalidates a session issued by an already-redeeming link', async () => {
  const cookie = await signInByEmail(email);
  const token = await requestEmailLink(email);
  const { internalAdapter } = await auth.$context;
  const findUser = internalAdapter.findUserByEmail.bind(internalAdapter);
  const consumed = Promise.withResolvers<void>();
  const resume = Promise.withResolvers<void>();
  const pausedLookup = vi
    .spyOn(internalAdapter, 'findUserByEmail')
    .mockImplementation(async (...args) => {
      consumed.resolve();
      await resume.promise;
      return findUser(...args);
    });
  const redemption = confirmEmailLink(token).then((response) => response);
  let deletion;
  try {
    await Promise.race([
      consumed.promise,
      redemption.then(() => {
        throw new Error('Verification did not reach the user lookup.');
      }),
    ]);
    deletion = deleteMe(cookie)
      .expect(204)
      .then((response) => response);
    await vi.waitFor(async () => {
      const locks = await db.$queryRaw<{ waiting: boolean }[]>`
        SELECT EXISTS(SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND NOT granted) AS waiting`;
      expect(locks[0].waiting).toBe(true);
    });
  } finally {
    resume.resolve();
    await Promise.allSettled([redemption, deletion]);
    pausedLookup.mockRestore();
  }
  const newCookie = sessionCookie(await redemption, 204);
  await deletion;
  await deleteMe(newCookie).expect(401).expect(notLoggedIn);
  expect(await db.user.findUnique({ where: { email } })).toBeNull();
});

function deleteMe(cookie: string) {
  return request(app)
    .delete('/api/me')
    .set('Cookie', cookie)
    .set('Origin', authOrigin);
}

function notLoggedIn({ body }: { body: unknown }) {
  expect(body).toMatchObject({ error: 'not_logged_in' });
}
