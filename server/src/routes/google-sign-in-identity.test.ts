import { expect, it } from 'vitest';
import {
  claims,
  completeGoogle,
  email,
  expectUser,
  masterEmail,
  sessionCookie,
  signInByEmail,
  subject,
} from '../../test/google-sign-in.js';
import { db } from '../lib/db.js';

it.each([true, false])(
  'matches both sign-in methods (Google first: %s)',
  async (googleFirst) => {
    if (googleFirst) sessionCookie(await completeGoogle());
    else await signInByEmail(email);

    const user = await db.user.findUniqueOrThrow({ where: { email } });
    expect(user).toMatchObject({ name: '', emailVerified: true, image: null });
    const profile = {
      name: 'Saved Name',
      school: 'Saved School',
      locale: 'en',
      role: 'admin',
    } as const;
    await db.user.update({ where: { id: user.id }, data: profile });

    const cookie = googleFirst
      ? await signInByEmail(email)
      : sessionCookie(await completeGoogle());
    await expectUser(cookie, { ...profile, id: user.id, email });
    const account = await db.account.findUniqueOrThrow({
      where: {
        providerId_accountId: { providerId: 'google', accountId: subject },
      },
    });
    expect(account).toMatchObject({
      userId: user.id,
      accessToken: null,
      idToken: null,
    });
    expect(await db.session.count({ where: { userId: user.id } })).toBe(2);
  },
);

it('keeps the subject linked to its original user when the Google email changes', async () => {
  claims.email = `${subject}@school.example`;
  claims.hd = 'school.example';
  const cookie = sessionCookie(await completeGoogle());
  const user = await db.user.findUniqueOrThrow({
    where: { email: String(claims.email) },
  });
  await expectUser(cookie, { id: user.id });
  await signInByEmail(email);

  claims.email = email;
  delete claims.hd;
  await expectUser(sessionCookie(await completeGoogle()), {
    id: user.id,
    email: user.email,
  });
});

it.each([
  { email: undefined },
  { sub: undefined },
  { email_verified: undefined },
  { email_verified: false },
  { email_verified: 'true' },
  { aud: 'wrong-audience' },
  { iss: 'https://other.example' },
  { email: 'not-an-email' },
  { exp: 1 },
])('rejects invalid ID token claims %o', async (overrides) => {
  Object.assign(claims, overrides);
  const response = await completeGoogle();
  expect(response.status).toBe(403);
  expect(response.body).toMatchObject({ error: 'forbidden' });
  expect(await db.user.findUnique({ where: { email } })).toBeNull();
});

it('does not link Google to an existing account with an unverified email', async () => {
  await db.user.create({
    data: { id: subject, email, name: '', emailVerified: false },
  });
  const response = await completeGoogle();

  expect(response.status).toBe(403);
  expect(response.body).toMatchObject({ error: 'forbidden' });
  expect(response.get('Set-Cookie')).toBeUndefined();
  expect(await db.account.count({ where: { userId: subject } })).toBe(0);
  expect(await db.session.count({ where: { userId: subject } })).toBe(0);
});

it('requires email-link proof for a third-party address even when Google says it is verified', async () => {
  claims.email = masterEmail;
  for (const existing of [false, true]) {
    if (existing)
      await db.user.create({
        data: {
          id: subject,
          email: masterEmail,
          name: '',
          emailVerified: true,
        },
      });
    const response = await completeGoogle({ hd: 'example.com' });
    expect(response.status).toBe(403);
    expect(response.body).toMatchObject({ error: 'forbidden' });
    expect(response.get('Set-Cookie')).toBeUndefined();
    expect(await db.user.count({ where: { email: masterEmail } })).toBe(
      Number(existing),
    );
    expect(await db.account.count({ where: { accountId: subject } })).toBe(0);
    expect(await db.session.count({ where: { userId: subject } })).toBe(0);
  }
  await expectUser(await signInByEmail(masterEmail), {
    id: subject,
    role: 'master_admin',
  });
  expect(await db.account.count({ where: { accountId: subject } })).toBe(0);
});

it('enforces the registration deadline for new Google accounts and allows existing users', async () => {
  await signInByEmail(email);
  await db.settings.create({ data: { registrationDeadline: new Date(0) } });
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  await expectUser(sessionCookie(await completeGoogle()), { id: user.id });
  await expectUser(sessionCookie(await completeGoogle()), { id: user.id });

  claims.email = `${subject}-new@gmail.com`;
  claims.sub = `${subject}-new`;
  const response = await completeGoogle();
  expect(response.status).toBe(409);
  expect(response.body).toMatchObject({ error: 'registration_closed' });
  expect(
    await db.user.findUnique({ where: { email: String(claims.email) } }),
  ).toBeNull();
});
