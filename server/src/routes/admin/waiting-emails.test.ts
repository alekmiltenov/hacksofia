import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { hasError } from '../../../test/has-error.js';
import { loginCookie } from '../../../test/login.js';
import { app } from '../../app.js';
import { authOrigin } from '../../lib/auth.js';
import { db } from '../../lib/db.js';

const adminId = randomUUID();
const participantId = randomUUID();
const path = '/api/admin/waiting-emails';
const fetchProvider = vi.fn<typeof fetch>();
let cookie: string;

type Message = { to: string[]; subject: string; text: string };

beforeEach(async () => {
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('RESEND_API_KEY', 'resend-test-key');
  vi.stubEnv('EMAIL_FROM', 'notifications@example.com');
  vi.stubGlobal(
    'fetch',
    fetchProvider
      .mockReset()
      .mockImplementation(() => Promise.resolve(Response.json({ data: [] }))),
  );
  await db.user.createMany({
    data: [adminId, participantId].map((id) => ({
      id,
      name: 'Test user',
      email: `${id}@example.com`,
      role: id === adminId ? 'admin' : 'participant',
    })),
  });
  cookie = await loginCookie(adminId);
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await db.waitingEmail.deleteMany();
  await db.settings.deleteMany();
  await db.adminLog.deleteMany({ where: { adminId } });
  await db.user.deleteMany({ where: { id: { in: [adminId, participantId] } } });
});

it('is only for admins, from the site itself', async () => {
  await wait(1);
  const participant = await loginCookie(participantId);
  await request(app).get(path).expect(401);
  await request(app).get(path).set('Cookie', participant).expect(403);
  await request(app)
    .post(`${path}/send`)
    .set({ Cookie: participant, Origin: authOrigin })
    .expect(403);
  await request(app)
    .post(`${path}/send`)
    .set('Cookie', cookie)
    .expect(403)
    .expect(hasError('forbidden'));
  expect(fetchProvider).not.toHaveBeenCalled();
});

it('counts the people without naming them', async () => {
  await wait(2);
  const response = await request(app).get(path).set('Cookie', cookie);
  expect(response.status).toBe(200);
  expect(response.body).toEqual({ count: 2 });
});

it.each([
  { signUpsOpen: false },
  { registrationDeadline: new Date(Date.now() - 1000) },
])('sends nothing while people cannot sign up (%o)', async (settings) => {
  await db.settings.create({ data: settings });
  await wait(1);
  await send().expect(409).expect(hasError('sign_ups_not_open'));
  expect(fetchProvider).not.toHaveBeenCalled();
  expect(await db.waitingEmail.count()).toBe(1);
});

it('tells each person in their language, without a sign-in link, and empties the list', async () => {
  await db.waitingEmail.createMany({
    data: [
      { email: 'bg@example.com', locale: 'bg', createdAt: new Date(1) },
      { email: 'en@example.com', locale: 'en', createdAt: new Date(2) },
    ],
  });

  const response = await send().expect(200);

  expect(response.body).toEqual({ sent: 2 });
  expect(sentBatches()).toMatchObject([
    [
      {
        to: ['bg@example.com'],
        subject: 'Регистрацията за HackSofia е отворена',
      },
      {
        to: ['en@example.com'],
        subject: 'HackSofia registration is open',
      },
    ],
  ]);
  for (const { text } of sentBatches()[0]) {
    expect(text).toContain(`${authOrigin}/#register`);
    expect(text).not.toContain('token');
  }
  expect(await db.waitingEmail.count()).toBe(0);
  expect(await logEntries()).toMatchObject([
    {
      action: 'waiting_emails.send',
      targetType: 'waiting_emails',
      before: null,
      after: { sent: 2, rejected: 0 },
    },
  ]);
});

it('does nothing when nobody is waiting', async () => {
  expect((await send().expect(200)).body).toEqual({ sent: 0 });
  expect(fetchProvider).not.toHaveBeenCalled();
  expect(await logEntries()).toEqual([]);
});

it('sends 100 at a time, and after a failure only the rest again', async () => {
  await wait(150);
  fetchProvider
    .mockResolvedValueOnce(Response.json({ data: [] }))
    .mockResolvedValueOnce(new Response(null, { status: 500 }));

  await send().expect(503).expect(hasError('email_delivery_failed'));
  expect(await db.waitingEmail.count()).toBe(50);

  expect((await send().expect(200)).body).toEqual({ sent: 50 });
  const [first, failed, again] = sentBatches();
  expect([first.length, failed.length]).toEqual([100, 50]);
  expect(again).toEqual(failed);
  // The same key, so Resend skips the batch if it did go out the first time.
  expect(idempotencyKey(2)).toBe(idempotencyKey(1));
  expect(idempotencyKey(1)).not.toBe(idempotencyKey(0));
  expect(await db.waitingEmail.count()).toBe(0);
});

it('drops an address Resend refuses and does not count it', async () => {
  await wait(3);
  fetchProvider.mockResolvedValueOnce(
    Response.json({
      data: [],
      errors: [{ index: 1, message: 'Invalid `to`' }],
    }),
  );
  expect((await send().expect(200)).body).toEqual({ sent: 2 });
  expect(await db.waitingEmail.count()).toBe(0);
  expect(await logEntries()).toMatchObject([
    { after: { sent: 2, rejected: 1 } },
  ]);
});

it('emails someone again who came back to the list', async () => {
  for (const createdAt of [new Date(1), new Date(2)]) {
    await db.waitingEmail.create({
      data: { email: 'back@example.com', createdAt },
    });
    await send().expect(200);
  }
  expect(idempotencyKey(1)).not.toBe(idempotencyKey(0));
});

function wait(count: number) {
  return db.waitingEmail.createMany({
    data: Array.from({ length: count }, (_, i) => ({
      email: `waiting-${i}@example.com`,
    })),
  });
}

function send() {
  return request(app)
    .post(`${path}/send`)
    .set({ Cookie: cookie, Origin: authOrigin });
}

function sentBatches() {
  return fetchProvider.mock.calls.map(([url, options]) => {
    expect(url).toBe('https://api.resend.com/emails/batch');
    return JSON.parse(options?.body as string) as Message[];
  });
}

function idempotencyKey(call: number) {
  return new Headers(fetchProvider.mock.calls[call][1]?.headers).get(
    'Idempotency-Key',
  );
}

function logEntries() {
  return db.adminLog.findMany({ where: { adminId } });
}
