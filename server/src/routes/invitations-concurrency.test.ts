import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import request from 'supertest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { app } from '../app.js';
import { auth, authOrigin } from '../lib/auth.js';
import { db } from '../lib/db.js';
import { TERMS_VERSION } from '../schemas/profile.js';

const testAuth = betterAuth({ ...auth.options, plugins: [testUtils()] });
const teamId = randomUUID();
const teamName = 'Invitation concurrency test';
const [leaderId, inviteeId, secondId] = ['leader', 'invitee', 'second'].map(
  (name) => `${teamId}-${name}`,
);
const send = vi.fn<typeof fetch>();

beforeEach(async () => {
  vi.stubGlobal(
    'fetch',
    send.mockReset().mockResolvedValue(new Response(null, { status: 200 })),
  );
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('RESEND_API_KEY', 'test-key');
  vi.stubEnv('EMAIL_FROM', 'notifications@example.com');
  await db.$transaction(async (tx) => {
    await tx.user.createMany({
      data: [leaderId, inviteeId, secondId].map((id) => ({
        id,
        email: `${id}@example.com`,
        name: id === inviteeId ? 'Invitee Name' : 'Participant Name',
        school: 'School Name',
        grade: '10',
        skills: ['backend'],
        tshirtSize: 'M',
        termsVersion: TERMS_VERSION,
        phone: '+359888888888',
        locale: 'bg',
      })),
    });
    await tx.team.create({
      data: { id: teamId, name: teamName, leaderId, inviteToken: teamId },
    });
    await tx.user.update({ where: { id: leaderId }, data: { teamId } });
  });
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  await db.$transaction([
    db.team.deleteMany({ where: { id: teamId } }),
    db.user.deleteMany({ where: { id: { startsWith: teamId } } }),
  ]);
});

it.each([
  [
    'en',
    'You were invited to a HackSofia team',
    `The team “${teamName}” invited you to join. Accept or decline the invitation on your account page.\n\n${authOrigin}/account\n\nYou’re getting this email because you have a HackSofia account.`,
  ],
  [
    'bg',
    'Покана за отбор в HackSofia',
    `Отборът „${teamName}“ те кани да се присъединиш. Приеми или откажи поканата в профила си.\n\n${authOrigin}/account\n\nПолучаваш този имейл, защото имаш профил в HackSofia.`,
  ],
] as const)(
  'sends the invitation received email in %s',
  async (locale, subject, text) => {
    await db.user.update({ where: { id: inviteeId }, data: { locale } });
    await post(`/api/teams/${teamId}/invitations`, await login(leaderId))
      .send({ userId: inviteeId })
      .expect(201);
    expect(sentEmails()).toEqual([
      { to: [`${inviteeId}@example.com`], subject, text },
    ]);
  },
);

it.each([
  [
    'accept',
    'en',
    200,
    'Your HackSofia invitation was accepted',
    `Invitee Name accepted the invitation and is now on the team “${teamName}”.\n\n${authOrigin}/teams/${teamId}\n\nYou’re getting this email because you have a HackSofia account.`,
  ],
  [
    'accept',
    'bg',
    200,
    'Поканата ти в HackSofia беше приета',
    `Invitee Name прие поканата и вече е в отбора „${teamName}“.\n\n${authOrigin}/teams/${teamId}\n\nПолучаваш този имейл, защото имаш профил в HackSofia.`,
  ],
  [
    'decline',
    'en',
    204,
    'Your HackSofia invitation was declined',
    `Invitee Name declined the invitation to join the team “${teamName}”.\n\n${authOrigin}/teams/${teamId}\n\nYou’re getting this email because you have a HackSofia account.`,
  ],
  [
    'decline',
    'bg',
    204,
    'Поканата ти в HackSofia беше отказана',
    `Invitee Name отказа поканата да се присъедини към отбора „${teamName}“.\n\n${authOrigin}/teams/${teamId}\n\nПолучаваш този имейл, защото имаш профил в HackSofia.`,
  ],
] as const)(
  'sends the invitation %s email in %s',
  async (action, locale, expectedStatus, subject, text) => {
    await db.user.update({ where: { id: leaderId }, data: { locale } });
    const invitation = await db.invitation.create({
      data: { teamId, userId: inviteeId },
    });
    await post(
      `/api/invitations/${invitation.id}/${action}`,
      await login(inviteeId),
    ).expect(expectedStatus);
    expect(sentEmails()).toEqual([
      { to: [`${leaderId}@example.com`], subject, text },
    ]);
  },
);

it.each([
  [
    'en',
    `A participant declined the invitation to join the team “${teamName}”.\n\n${authOrigin}/teams/${teamId}\n\nYou’re getting this email because you have a HackSofia account.`,
  ],
  [
    'bg',
    `Участник отказа поканата да се присъедини към отбора „${teamName}“.\n\n${authOrigin}/teams/${teamId}\n\nПолучаваш този имейл, защото имаш профил в HackSofia.`,
  ],
] as const)(
  'uses a neutral fallback in %s when an unnamed invitee declines',
  async (locale, text) => {
    await db.user.update({ where: { id: leaderId }, data: { locale } });
    await db.user.update({ where: { id: inviteeId }, data: { name: '' } });
    const invitation = await db.invitation.create({
      data: { teamId, userId: inviteeId },
    });
    await post(
      `/api/invitations/${invitation.id}/decline`,
      await login(inviteeId),
    ).expect(204);
    expect(sentEmails()).toEqual([
      {
        to: [`${leaderId}@example.com`],
        subject:
          locale === 'en'
            ? 'Your HackSofia invitation was declined'
            : 'Поканата ти в HackSofia беше отказана',
        text,
      },
    ]);
  },
);

it('gives the last spot to exactly one of two concurrent invitation accepts', async () => {
  await db.user.createMany({
    data: ['third', 'fourth', 'fifth'].map((name) => ({
      id: `${teamId}-${name}`,
      email: `${teamId}-${name}@example.com`,
      name,
      teamId,
    })),
  });
  const first = await db.invitation.create({
    data: { teamId, userId: inviteeId },
  });
  const second = await db.invitation.create({
    data: { teamId, userId: secondId },
  });
  const [firstCookie, secondCookie] = await Promise.all([
    login(inviteeId),
    login(secondId),
  ]);
  let responses: Promise<request.Response[]> | undefined;
  try {
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Team" WHERE id = ${teamId} FOR UPDATE`;
      responses = Promise.all([
        post(`/api/invitations/${first.id}/accept`, firstCookie),
        post(`/api/invitations/${second.id}/accept`, secondCookie),
      ]);
      await vi.waitFor(
        async () => {
          const [{ waiting }] = await db.$queryRaw<{ waiting: number }[]>`
            SELECT count(*)::int AS waiting FROM pg_stat_activity
            WHERE datname = current_database()
              AND query LIKE '%FROM "Team"%FOR UPDATE%'
              AND cardinality(pg_blocking_pids(pid)) > 0`;
          expect(waiting).toBe(2);
        },
        { timeout: 3000 },
      );
    });
  } finally {
    await responses;
  }

  const results = await responses!;
  expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
  const failed = results.find(({ status }) => status === 409);
  expect(failed?.body).toMatchObject({ error: 'team_full' });
  expect(await db.user.count({ where: { teamId } })).toBe(5);
  const rows = await db.invitation.findMany({
    where: { id: { in: [first.id, second.id] } },
    select: { status: true },
  });
  expect(rows.map(({ status }) => status).sort()).toEqual([
    'accepted',
    'pending',
  ]);
  expect(sentEmails()).toHaveLength(1);
});

it('creates only one pending invitation when two identical invitations race', async () => {
  const leaderCookie = await login(leaderId);
  let responses: Promise<request.Response[]> | undefined;
  try {
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Team" WHERE id = ${teamId} FOR UPDATE`;
      responses = Promise.all([
        post(`/api/teams/${teamId}/invitations`, leaderCookie).send({
          userId: inviteeId,
        }),
        post(`/api/teams/${teamId}/invitations`, leaderCookie).send({
          userId: inviteeId,
        }),
      ]);
      await vi.waitFor(
        async () => {
          const [{ waiting }] = await db.$queryRaw<{ waiting: number }[]>`
            SELECT count(*)::int AS waiting FROM pg_stat_activity
            WHERE datname = current_database()
              AND query LIKE '%FROM "Team"%FOR UPDATE%'
              AND cardinality(pg_blocking_pids(pid)) > 0`;
          expect(waiting).toBe(2);
        },
        { timeout: 3000 },
      );
    });
  } finally {
    await responses;
  }

  const results = await responses!;
  expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
  const failed = results.find(({ status }) => status === 409);
  expect(failed?.body).toMatchObject({ error: 'invitation_already_pending' });
  expect(
    await db.invitation.count({
      where: { teamId, userId: inviteeId, status: 'pending' },
    }),
  ).toBe(1);
  expect(sentEmails()).toHaveLength(1);
});

async function login(userId: string) {
  const { test } = await testAuth.$context;
  const {
    cookies: [session],
  } = await test.login({ userId });
  return `${session.name}=${session.value}`;
}

function post(path: string, cookie: string) {
  return request(app)
    .post(path)
    .set('Cookie', cookie)
    .set('Origin', authOrigin);
}

function sentEmails() {
  return send.mock.calls.map(([, options]) => {
    if (typeof options?.body !== 'string') {
      throw new Error('Missing Resend payload.');
    }
    const { to, subject, text } = JSON.parse(options.body) as {
      to: string[];
      subject: string;
      text: string;
    };
    return { to, subject, text };
  });
}
