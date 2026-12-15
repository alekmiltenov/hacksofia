import request from 'supertest';
import { expect, it, vi } from 'vitest';
import { app } from '../app.js';
import { authOrigin } from '../lib/auth.js';
import { db } from '../lib/db.js';
import { TERMS_VERSION } from '../schemas/profile.js';
import { logger } from '../lib/logger.js';
import { hasError } from '../../test/has-error.js';
import {
  decision,
  leaderId,
  otherTeamId,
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

it('creates one pending request, emails the leader, and returns only the allowed fields', async () => {
  const [requester, leader] = await Promise.all([
    loginCookie(requesterId),
    loginCookie(leaderId),
  ]);
  await db.joinRequest.create({
    data: { userId: requesterId, teamId, status: 'cancelled' },
  });
  let pendingAtDelivery = 0;
  send.mockImplementationOnce(async () => {
    pendingAtDelivery = await db.joinRequest.count({
      where: { teamId, userId: requesterId, status: 'pending' },
    });
    return new Response(null, { status: 201 });
  });

  const results = await Promise.all([
    post(path, requester),
    post(path, requester),
  ]);
  expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
  expect(results.find(({ status }) => status === 409)?.body).toMatchObject({
    error: 'request_already_pending',
  });
  const { id, createdAt } = await db.joinRequest.findFirstOrThrow({
    where: { teamId, userId: requesterId, status: 'pending' },
  });
  const joinRequest = {
    id,
    teamId,
    status: 'pending',
    createdAt: createdAt.toISOString(),
  };
  expect(results.find(({ status }) => status === 201)?.body).toEqual({
    joinRequest,
  });
  expect(pendingAtDelivery).toBe(1);
  expectEmail(leaderId, 'Нова заявка за присъединяване в HackSofia');

  await request(app)
    .get(path)
    .set('Cookie', leader)
    .expect('Cache-Control', 'no-store')
    .expect(200, {
      joinRequests: [
        {
          ...joinRequest,
          user: { ...profile, id: requesterId, lookingForTeam: true },
        },
      ],
    });
  await request(app)
    .get('/api/me')
    .set('Cookie', requester)
    .expect(200)
    .expect(({ body }) => {
      expect(body).toMatchObject({
        joinRequests: [
          {
            id,
            createdAt: createdAt.toISOString(),
            team: { id: teamId, name: teamName },
          },
        ],
      });
    });
  await request(app)
    .get('/api/me')
    .set('Cookie', leader)
    .expect(200)
    .expect(({ body }) => {
      expect(body).toMatchObject({ joinRequests: [] });
    });
  await request(app)
    .patch('/api/me')
    .set('Origin', authOrigin)
    .set('Cookie', requester)
    .send({ name: 'Updated Name' })
    .expect(200)
    .expect(({ body }) => {
      expect(body).toMatchObject({
        user: { name: 'Updated Name' },
        joinRequests: [
          {
            id,
            createdAt: createdAt.toISOString(),
            team: { id: teamId, name: teamName },
          },
        ],
      });
    });
});

it.each([
  ['accept', 'accepted', 201],
  ['decline', 'declined', 503],
] as const)(
  'commits %s before attempting the requester email',
  async (action, status, deliveryStatus) => {
    const [leader, requester] = await Promise.all([
      loginCookie(leaderId),
      loginCookie(requesterId),
    ]);
    const row = await db.joinRequest.create({
      data: { teamId, userId: requesterId },
    });
    const other = await db.joinRequest.create({
      data: { teamId: otherTeamId, userId: requesterId },
    });
    const invitation = await db.invitation.create({
      data: { teamId, userId: requesterId },
    });
    const warn = vi.spyOn(logger, 'warn');
    let committed;
    send.mockImplementationOnce(async () => {
      committed = await db.joinRequest.findUnique({
        where: { id: row.id },
        include: { user: { select: { teamId: true } } },
      });
      return new Response(null, { status: deliveryStatus });
    });

    await post(decision(row.id, action), leader).expect(204, '');
    expect(committed).toMatchObject({
      status,
      user: { teamId: action === 'accept' ? teamId : null },
    });
    const otherStatus = action === 'accept' ? 'cancelled' : 'pending';
    expect(
      await db.joinRequest.findUnique({ where: { id: other.id } }),
    ).toMatchObject({ status: otherStatus });
    expect(
      await db.invitation.findUnique({ where: { id: invitation.id } }),
    ).toMatchObject({ status: otherStatus });
    for (const [nextAction, cookie] of [
      ['accept', leader],
      ['decline', leader],
      ['cancel', requester],
    ] as const) {
      await post(decision(row.id, nextAction), cookie)
        .expect(409)
        .expect(hasError('request_not_pending'));
    }
    expectEmail(requesterId, `HackSofia join request ${status}`);
    if (deliveryStatus === 503) {
      expect(warn).toHaveBeenCalledWith(
        { status: deliveryStatus },
        'Could not send the join request email',
      );
    }
  },
);

it('lets the requester cancel silently and apply to the team again', async () => {
  const requester = await loginCookie(requesterId);
  const row = await db.joinRequest.create({
    data: { teamId, userId: requesterId },
  });
  await post(decision(row.id, 'cancel'), requester).expect(204, '');
  expect(
    await db.joinRequest.findUnique({ where: { id: row.id } }),
  ).toMatchObject({ status: 'cancelled' });
  expect(send).not.toHaveBeenCalled();
  await post(path, requester).expect(201);
});

it('reads leader and pending requests from one snapshot without locking', async () => {
  const leader = await loginCookie(leaderId);
  const memberId = `${teamId}-member`;
  await db.user.create({
    data: {
      ...profile,
      id: memberId,
      email: `${memberId}@example.com`,
      phone: '+359888888888',
      tshirtSize: 'M',
      termsVersion: TERMS_VERSION,
      teamId,
    },
  });

  const runTransaction = db.$transaction.bind(db);
  vi.spyOn(db, '$transaction').mockImplementationOnce(
    (
      fn: Parameters<typeof db.$transaction>[0],
      options?: Parameters<typeof db.$transaction>[1],
    ) => {
      if (typeof fn !== 'function') {
        throw new Error('Expected interactive transaction');
      }
      return runTransaction(async (tx) => {
        const findPending = tx.joinRequest.findMany.bind(tx.joinRequest);
        vi.spyOn(tx.joinRequest, 'findMany').mockImplementationOnce((async (
          args: Parameters<typeof tx.joinRequest.findMany>[0],
        ) => {
          await db.team.update({
            where: { id: teamId },
            data: { leaderId: memberId },
          });
          await db.joinRequest.create({
            data: { teamId, userId: requesterId },
          });
          return findPending(args);
        }) as unknown as typeof tx.joinRequest.findMany);
        return fn(tx);
      }, options);
    },
  );

  await request(app)
    .get(path)
    .set('Cookie', leader)
    .expect(200, { joinRequests: [] });

  await request(app)
    .get(path)
    .set('Cookie', leader)
    .expect(403)
    .expect(hasError('forbidden'));
});

function expectEmail(userId: string, subject: string) {
  expect(send).toHaveBeenCalledExactlyOnceWith(
    'https://api.resend.com/emails',
    expect.anything(),
  );
  const [, options] = send.mock.calls[0];
  if (typeof options?.body !== 'string')
    throw new Error('Missing Resend payload.');
  const payload = JSON.parse(options.body) as {
    to: string[];
    subject: string;
    text: string;
  };
  expect(payload).toMatchObject({
    to: [`${userId}@example.com`],
    subject,
  });
  expect(payload.text).toContain(teamName);
}
