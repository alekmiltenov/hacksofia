import type request from 'supertest';
import { expect, it, vi } from 'vitest';
import { db } from '../lib/db.js';
import {
  decision,
  hasError,
  leaderId,
  login,
  path,
  post,
  profile,
  requesterId,
  send,
  setupJoinRequestTests,
  teamId,
  teamName,
} from '../../test/join-requests.js';

setupJoinRequestTests();

it.each([
  [
    'en',
    'New HackSofia join request',
    `Someone requested to join "${teamName}". Review the request on the HackSofia site.`,
  ],
  [
    'bg',
    'Нова заявка за присъединяване в HackSofia',
    `Има нова заявка за присъединяване към „${teamName}“. Виж заявката на сайта на HackSofia.`,
  ],
] as const)(
  'sends the join-request received email in %s',
  async (locale, subject, text) => {
    await db.user.update({ where: { id: leaderId }, data: { locale } });
    await post(path, await login(requesterId)).expect(201);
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
    `Your request to join "${teamName}" was accepted.`,
  ],
  [
    'accept',
    'bg',
    'Заявката ти за присъединяване в HackSofia е приета',
    `Заявката ти за присъединяване към „${teamName}“ е приета.`,
  ],
  [
    'decline',
    'en',
    'HackSofia join request declined',
    `Your request to join "${teamName}" was declined.`,
  ],
  [
    'decline',
    'bg',
    'Заявката ти за присъединяване в HackSofia е отказана',
    `Заявката ти за присъединяване към „${teamName}“ е отказана.`,
  ],
] as const)(
  'sends the join-request %s email in %s',
  async (action, locale, subject, text) => {
    await db.user.update({ where: { id: requesterId }, data: { locale } });
    const row = await db.joinRequest.create({
      data: { teamId, userId: requesterId },
    });
    await post(decision(row.id, action), await login(leaderId)).expect(204);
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
    },
  });
  const first = await db.joinRequest.create({
    data: { teamId, userId: requesterId },
  });
  const second = await db.joinRequest.create({
    data: { teamId, userId: secondId },
  });
  const leader = await login(leaderId);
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
