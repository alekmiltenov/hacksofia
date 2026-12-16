import request from 'supertest';
import { afterEach, beforeEach, expect, it } from 'vitest';
import {
  completeGoogle,
  confirmEmailLink,
  email,
  expectGoogleFailure,
  expectUser,
  fetchProvider,
  requestEmailLink,
  sessionCookie,
  signInByEmail,
} from '../../test/google-sign-in.js';
import { app } from '../app.js';
import { db } from '../lib/db.js';

const resend = 'https://api.resend.com/emails';

beforeEach(async () => {
  await db.settings.create({ data: { signUpsOpen: true } });
});

afterEach(async () => {
  await db.waitingEmail.deleteMany();
});

it('notes the email of a new person instead of sending a link', async () => {
  await setSignUps(false);
  const response = await askForLink(` ${email.toUpperCase()} `, 'bg');

  expect(response.body).toEqual({ success: true });
  expect(fetchProvider.mock.calls.map(([url]) => url)).not.toContain(resend);
  expect(
    await db.verification.count({ where: { value: { contains: email } } }),
  ).toBe(0);
  expect(await db.waitingEmail.findMany()).toMatchObject([
    { email, locale: 'bg' },
  ]);
});

it('keeps one entry per email, with the latest language', async () => {
  await setSignUps(false);
  await askForLink(email, 'bg');
  await askForLink(email, 'en');
  expect(await db.waitingEmail.findMany()).toMatchObject([
    { email, locale: 'en' },
  ]);
});

it('still signs in people who have an account', async () => {
  await signInByEmail(email);
  await setSignUps(false);

  await expectUser(await signInByEmail(email), { email });
  await expectUser(sessionCookie(await completeGoogle()), { email });
  expect(await db.waitingEmail.count()).toBe(0);
});

it('uses up a link from before the switch without creating an account', async () => {
  const token = await requestEmailLink(email);
  await setSignUps(false);

  const blocked = await confirmEmailLink(token).expect(409);
  expect(blocked.body).toMatchObject({ error: 'registration_not_open' });
  expect(blocked.get('Set-Cookie')).toBeUndefined();
  await confirmEmailLink(token).expect(400);
  await expectWaiting();
});

it('creates no account through Google, and keeps the language noted before', async () => {
  await setSignUps(false);
  await askForLink(email, 'bg');

  expectGoogleFailure(await completeGoogle(), 'registration_not_open');
  await expectWaiting('bg');
});

it('notes an email that only tried Google', async () => {
  await setSignUps(false);
  expectGoogleFailure(await completeGoogle(), 'registration_not_open');
  await expectWaiting();
});

it('takes the email off the list once the person has an account', async () => {
  await setSignUps(false);
  await askForLink(email, 'bg');
  await setSignUps(true);

  await signInByEmail(email);
  expect(await db.waitingEmail.count()).toBe(0);
});

async function setSignUps(signUpsOpen: boolean) {
  await db.settings.update({ where: { id: 1 }, data: { signUpsOpen } });
}

function askForLink(email: string, locale: 'bg' | 'en') {
  return request(app)
    .post('/api/auth/sign-in/magic-link')
    .send({ email, turnstileToken: 'challenge', locale })
    .expect(200);
}

async function expectWaiting(locale = 'en') {
  expect(await db.user.findUnique({ where: { email } })).toBeNull();
  expect(await db.waitingEmail.findMany()).toMatchObject([{ email, locale }]);
}
