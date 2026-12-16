import request from 'supertest';
import { expect, it, vi } from 'vitest';
import { adminId, write } from '../../../test/admin-users.js';
import {
  claims,
  completeGoogle,
  confirmEmailLink,
  email,
  expectUser,
  masterEmail,
  requestEmailLink,
  sessionCookie,
  signInByEmail,
  subject,
} from '../../../test/google-sign-in.js';
import { app } from '../../app.js';
import { auth, authOrigin } from '../../lib/auth.js';
import { db } from '../../lib/db.js';

it('rejects a plain admin editing another admin email without changing data or writing a log', async () => {
  const cookie = await signInByEmail(email);
  const admin = await db.user.update({
    where: { email },
    data: { role: 'admin' },
  });
  await write('patch', admin.id)
    .send({ email: `${subject}-new@example.com`, name: 'Updated name' })
    .expect(403)
    .expect(({ body }) => expect(body).toMatchObject({ error: 'forbidden' }));
  expect(await db.user.findUnique({ where: { id: admin.id } })).toEqual(admin);
  await expectUser(cookie, { id: admin.id, email });
  expect(await db.adminLog.count({ where: { adminId } })).toBe(0);

  await write('patch', admin.id).send({ name: 'Updated name' }).expect(200);
  await expectUser(cookie, { name: 'Updated name', email });
});

it('rejects a plain admin editing their own email', async () => {
  await write('patch', adminId)
    .send({ email: `${subject}-new@example.com` })
    .expect(403)
    .expect(({ body }) => expect(body).toMatchObject({ error: 'forbidden' }));
  expect(await db.adminLog.count({ where: { adminId } })).toBe(0);
});

it('lets the master admin change a plain admin email', async () => {
  const cookie = await signInByEmail(masterEmail);
  const master = await db.user.findUniqueOrThrow({
    where: { email: masterEmail },
  });
  const newEmail = `${subject}-new@example.com`;
  await db.waitingEmail.create({ data: { email: newEmail } });
  try {
    await request(app)
      .patch(`/api/admin/users/${adminId}`)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send({ email: newEmail })
      .expect(200);
    expect(await db.user.findUnique({ where: { id: adminId } })).toMatchObject({
      email: newEmail,
      role: 'admin',
      emailVerified: false,
    });
    expect(await db.waitingEmail.count()).toBe(0);
  } finally {
    await db.waitingEmail.deleteMany();
    await db.adminLog.deleteMany({
      where: { adminId: master.id, targetId: adminId },
    });
  }
});

it('revokes old credentials and joins fresh email and Google sign-ins to the same user', async () => {
  const oldCookie = sessionCookie(await completeGoogle());
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  const newEmail = `${subject}-new@gmail.com`;
  const oldToken = await requestEmailLink(email);
  const destinationToken = await requestEmailLink(newEmail);
  await write('patch', user.id)
    .send({ email: ` ${newEmail.toUpperCase()} ` })
    .expect(200);
  expect(
    await db.user.findUniqueOrThrow({ where: { id: user.id } }),
  ).toMatchObject({ email: newEmail, emailVerified: false });
  expect(await db.session.count({ where: { userId: user.id } })).toBe(0);
  expect(await db.account.count({ where: { userId: user.id } })).toBe(0);
  await request(app)
    .get('/api/me')
    .set('Cookie', oldCookie)
    .expect(200, { user: null });
  for (const token of [oldToken, destinationToken])
    await confirmEmailLink(token)
      .expect(400)
      .expect(({ body }) =>
        expect(body).toMatchObject({ error: 'invalid_sign_in_link' }),
      );
  await completeGoogle()
    .then(sessionCookie)
    .then((cookie) => expectUser(cookie, { email }));
  expect(
    await db.user.findUniqueOrThrow({ where: { email } }),
  ).not.toMatchObject({ id: user.id });
  const newCookie = await signInByEmail(newEmail);
  await expectUser(newCookie, { id: user.id, email: newEmail });
  claims.email = newEmail;
  claims.sub = `${subject}-new`;
  await expectUser(sessionCookie(await completeGoogle()), {
    id: user.id,
    email: newEmail,
  });
});

it('revokes a Google session issued while an email edit waits for sign-in', async () => {
  sessionCookie(await completeGoogle());
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  const { internalAdapter } = await auth.$context;
  const findOwner = internalAdapter.findAccountOwnerByKey.bind(internalAdapter);
  const entered = Promise.withResolvers<void>();
  const resume = Promise.withResolvers<void>();
  const pausedLookup = vi
    .spyOn(internalAdapter, 'findAccountOwnerByKey')
    .mockImplementation(async (...args) => {
      entered.resolve();
      await resume.promise;
      return findOwner(...args);
    });
  const signIn = completeGoogle();
  let update;
  try {
    await Promise.race([
      entered.promise,
      signIn.then(() => {
        throw new Error('Google lookup was not paused.');
      }),
    ]);
    update = write('patch', user.id)
      .send({ email: `${subject}-new@gmail.com` })
      .expect(200)
      .then((response) => response);
    await vi.waitFor(async () => {
      const [lock] = await db.$queryRaw<{ waiting: boolean }[]>`
        SELECT EXISTS(SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND NOT granted
          AND database = (SELECT oid FROM pg_database WHERE datname = current_database())) AS waiting`;
      expect(lock.waiting).toBe(true);
    });
  } finally {
    resume.resolve();
    await Promise.allSettled([signIn, update]);
    pausedLookup.mockRestore();
  }
  await update;
  await request(app)
    .get('/api/me')
    .set('Cookie', sessionCookie(await signIn))
    .expect(200, { user: null });
});
