import type request from 'supertest';
import { expect, it, vi } from 'vitest';
import { authOrigin } from '../lib/auth-origin.js';
import { db } from '../lib/db.js';
import { TERMS_VERSION } from '../schemas/profile.js';
import { hasError } from '../../test/has-error.js';
import {
  decision,
  leaderId,
  path,
  post,
  profile,
  requesterId,
  send,
  setupJoinRequestTests,
  teamId,
  teamName,
} from '../../test/join-requests.js';
import { loginCookie } from '../../test/login.js';

setupJoinRequestTests();

it.each([
  [
    'en',
    'New HackSofia join request',
    `There’s a new request to join “${teamName}”. Accept or decline it on the team’s page.\n\n${authOrigin}/teams/${teamId}\n\nYou’re getting this email because you have a HackSofia account.`,
  ],
  [
    'bg',
    'Нова заявка за присъединяване в HackSofia',
    `Има нова заявка за присъединяване към „${teamName}“. Приеми я или я откажи на страницата на отбора.\n\n${authOrigin}/teams/${teamId}\n\nПолучаваш този имейл, защото имаш профил в HackSofia.`,
  ],
] as const)(
  'sends the join-request received email in %s',
  async (locale, subject, text) => {
    await db.user.update({ where: { id: leaderId }, data: { locale } });
    await post(path, await loginCookie(requesterId)).expect(201);
    expect(sentEmails()).toEqual([
      { to: [`${leaderId}@example.com`], subject, text },
    ]);
  },
);

it.each([
  [
    'accept',
    'en',
    'HackSofia join request accepted',
    `Your request to join “${teamName}” was accepted.\n\n${authOrigin}/teams/${teamId}\n\nYou’re getting this email because you have a HackSofia account.`,
  ],
  [
    'accept',
    'bg',
    'Заявката ти за присъединяване в HackSofia е приета',
    `Заявката ти за присъединяване към „${teamName}“ е приета.\n\n${authOrigin}/teams/${teamId}\n\nПолучаваш този имейл, защото имаш профил в HackSofia.`,
  ],
  [
    'decline',
    'en',
    'HackSofia join request declined',
    `Your request to join “${teamName}” was declined. You can try another team or create your own.\n\n${authOrigin}/teams\n\nYou’re getting this email because you have a HackSofia account.`,
  ],
  [
    'decline',
    'bg',
    'Заявката ти за присъединяване в HackSofia е отказана',
    `Заявката ти за присъединяване към „${teamName}“ е отказана. Можеш да пробваш в друг отбор или да създадеш свой.\n\n${authOrigin}/teams\n\nПолучаваш този имейл, защото имаш профил в HackSofia.`,
  ],
] as const)(
  'sends the join-request %s email in %s',
  async (action, locale, subject, text) => {
    await db.user.update({ where: { id: requesterId }, data: { locale } });
    const row = await db.joinRequest.create({
      data: { teamId, userId: requesterId },
    });
    await post(decision(row.id, action), await loginCookie(leaderId)).expect(
      204,
    );
    expect(sentEmails()).toEqual([
      { to: [`${requesterId}@example.com`], subject, text },
    ]);
  },
);

it('gives the last spot to exactly one of two concurrent join-request accepts', async () => {
  const secondId = `${teamId}-second`;
  await db.user.createMany({
    data: ['third', 'fourth', 'fifth'].map((name) => ({
      id: `${teamId}-${name}`,
      email: `${teamId}-${name}@example.com`,
      name,
      teamId,
    })),
  });
  await db.user.create({
    data: {
      ...profile,
      id: secondId,
      email: `${secondId}@example.com`,
      phone: '+359888888888',
      tshirtSize: 'M',
      termsVersion: TERMS_VERSION,
    },
  });
  const first = await db.joinRequest.create({
    data: { teamId, userId: requesterId },
  });
  const second = await db.joinRequest.create({
    data: { teamId, userId: secondId },
  });
  const leader = await loginCookie(leaderId);
  let responses: Promise<request.Response[]> | undefined;
  try {
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Team" WHERE id = ${teamId} FOR UPDATE`;
      responses = Promise.all([
        post(decision(first.id, 'accept'), leader),
        post(decision(second.id, 'accept'), leader),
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
  expect(results.map(({ status }) => status).sort()).toEqual([204, 409]);
  const failed = results.find(({ status }) => status === 409);
  hasError('team_full')(failed!);
  expect(await db.user.count({ where: { teamId } })).toBe(5);
  const rows = await db.joinRequest.findMany({
    where: { id: { in: [first.id, second.id] } },
    select: { status: true },
  });
  expect(rows.map(({ status }) => status).sort()).toEqual([
    'accepted',
    'pending',
  ]);
  expect(sentEmails()).toHaveLength(1);
});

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
