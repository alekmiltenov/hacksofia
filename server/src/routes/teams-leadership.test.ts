import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import request from 'supertest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { app } from '../app.js';
import { auth, authOrigin } from '../lib/auth.js';
import { db } from '../lib/db.js';
import { logger } from '../lib/logger.js';

const testAuth = betterAuth({ ...auth.options, plugins: [testUtils()] });
const teamId = randomUUID();
const leaderId = `${teamId}-leader`;
const memberId = `${teamId}-member`;
const adminId = `${teamId}-admin`;
const memberEmail = `${memberId}@example.com`;
const teamName = 'Leadership test';
const path = `/api/teams/${teamId}`;
const send = vi.fn<typeof fetch>();

beforeEach(async () => {
  vi.stubGlobal('fetch', send.mockReset());
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('RESEND_API_KEY', 'test-key');
  vi.stubEnv('EMAIL_FROM', 'notifications@example.com');
  await db.$transaction(async (tx) => {
    await tx.user.createMany({
      data: [leaderId, memberId, adminId].map((id) => ({
        id,
        name: id,
        email: `${id}@example.com`,
        phone: '+359888000111',
        tshirtSize: 'M',
        allergies: 'Nuts',
        role: id === adminId ? 'admin' : 'participant',
      })),
    });
    await tx.team.create({
      data: { id: teamId, name: teamName, leaderId, inviteToken: teamId },
    });
    await tx.user.updateMany({
      where: { id: { in: [leaderId, memberId] } },
      data: { teamId },
    });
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

it('requires a valid session, the site origin, and current leadership for both writes', async () => {
  const [leader, member, admin] = await Promise.all([
    login(leaderId),
    login(memberId),
    login(adminId),
  ]);
  for (const call of [transfer, remove]) {
    await call(leader)
      .unset('Cookie')
      .expect(401)
      .expect(hasError('not_logged_in'));
    await call(leader)
      .unset('Origin')
      .expect(403)
      .expect(hasError('forbidden'));
    await call(leader).set('Origin', 'https://other.example').expect(403);
    await call(member).expect(403).expect(hasError('forbidden'));
    await call(admin).expect(403).expect(hasError('forbidden'));
  }
  expect(send).not.toHaveBeenCalled();
});

it('validates path and query parameters and strictly checks the transfer body', async () => {
  const leader = await login(leaderId);
  const post = () => write('post', `${path}/leader`, leader);
  for (const invalid of [
    transfer(leader).query({ extra: '1' }),
    remove(leader).query({ extra: '1' }),
    remove(leader).send({}),
    remove(leader).type('text').send('extra'),
    remove(leader, 'a%2Fb'),
    remove(leader, '%ZZ'),
    write('delete', `/api/teams/%20/members/${memberId}`, leader),
    write('post', '/api/teams/%20/leader', leader).send({ userId: memberId }),
    post(),
    post().send({}),
    post().send({ userId: '' }),
    post().send({ userId: 123 }),
    post().send({ userId: 'a/b' }),
    post().send({ userId: memberId, extra: true }),
    post().send([{ userId: memberId }]),
    post()
      .type('text')
      .send(JSON.stringify({ userId: memberId })),
  ]) {
    await invalid.expect(400).expect(hasError('validation_failed'));
  }
  expect(send).not.toHaveBeenCalled();
});

it('rejects unknown teams, nonmembers, and the current leader as targets', async () => {
  const leader = await login(leaderId);
  const unknown = randomUUID();
  await write('post', `/api/teams/${unknown}/leader`, leader)
    .send({ userId: memberId })
    .expect(404)
    .expect(hasError('not_found'));
  await write('delete', `/api/teams/${unknown}/members/${memberId}`, leader)
    .expect(404)
    .expect(hasError('not_found'));
  for (const id of [adminId, unknown]) {
    await transfer(leader, id).expect(404).expect(hasError('not_found'));
    await remove(leader, id).expect(404).expect(hasError('not_found'));
  }
  await transfer(leader, leaderId)
    .expect(409)
    .expect(hasError('already_leader'));
  await remove(leader, leaderId)
    .expect(409)
    .expect(hasError('leader_must_transfer'));
  expect(send).not.toHaveBeenCalled();
});

it('returns public team data and gives authority to the new leader', async () => {
  const [leader, member] = await Promise.all([
    login(leaderId),
    login(memberId),
  ]);
  const team = {
    id: teamId,
    name: teamName,
    leaderId: memberId,
    members: [leaderId, memberId].map((id) => ({
      id,
      name: id,
      school: null,
      grade: null,
      skills: [],
      github: null,
      bio: null,
      avatar: null,
      lookingForTeam: false,
    })),
    mentor: null,
    track: null,
    stack: [],
    openRoles: [],
    targetSize: null,
    project: {
      title: null,
      description: null,
      repoUrl: null,
      websiteUrl: null,
      snapshotSha: null,
      snapshotAt: null,
    },
  };
  await transfer(leader).expect(200, { team });
  await request(app).get(path).expect(200, { team });
  await transfer(leader).expect(403).expect(hasError('forbidden'));
  await remove(leader).expect(403).expect(hasError('forbidden'));
  await transfer(member, leaderId).expect(200, { team: { ...team, leaderId } });
});

it.each([
  [
    'bg',
    `Премахнаха те от отбора „${teamName}“. Можеш да създадеш свой отбор или да се присъединиш към друг.\n\n${authOrigin}/teams\n\nПолучаваш този имейл, защото имаш профил в HackSofia.`,
    200,
  ],
  [
    'en',
    `You were removed from the team “${teamName}”. You can create a team or join another one.\n\n${authOrigin}/teams\n\nYou’re getting this email because you have a HackSofia account.`,
    503,
  ],
] as const)(
  'commits removal before attempting the %s email',
  async (locale, notification, status) => {
    await db.user.update({ where: { id: memberId }, data: { locale } });
    const [leader, member] = await Promise.all([
      login(leaderId),
      login(memberId),
    ]);
    const warn = vi.spyOn(logger, 'warn');
    let teamAtDelivery: string | null | undefined;
    send.mockImplementationOnce(async () => {
      const user = await db.user.findUniqueOrThrow({ where: { id: memberId } });
      teamAtDelivery = user.teamId;
      return new Response('provider details', { status });
    });

    await remove(leader).expect(204, '');
    expect(teamAtDelivery).toBeNull();
    expect(send).toHaveBeenCalledTimes(1);
    const [url, options] = send.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    if (typeof options?.body !== 'string')
      throw new Error('Missing Resend payload.');
    const { to, text } = JSON.parse(options.body) as {
      to: string[];
      text: string;
    };
    expect(to).toEqual([memberEmail]);
    expect(text).toBe(notification);
    if (status === 503) {
      expect(warn).toHaveBeenCalledExactlyOnceWith(
        { teamId },
        'Could not send team removal email',
      );
    } else {
      expect(warn).not.toHaveBeenCalled();
    }
    await request(app)
      .get('/api/me')
      .set('Cookie', member)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({ user: { id: memberId }, team: null });
      });
    await remove(leader).expect(404).expect(hasError('not_found'));
    expect(send).toHaveBeenCalledTimes(1);
  },
);

it('rate-limits member removals per user without affecting another user on the same IP', async () => {
  const firstLeaderId = `${teamId}-limit-1`;
  const secondUserId = `${teamId}-limit-2`;
  await db.$transaction(async (tx) => {
    await tx.user.createMany({
      data: [firstLeaderId, secondUserId].map((id) => ({
        id,
        name: id,
        email: `${id}@example.com`,
        phone: '+359888000111',
        tshirtSize: 'M',
      })),
    });
    await tx.team.update({
      where: { id: teamId },
      data: { leaderId: firstLeaderId },
    });
    await tx.user.update({
      where: { id: firstLeaderId },
      data: { teamId },
    });
  });
  const [firstLeader, secondUser] = await Promise.all([
    login(firstLeaderId),
    login(secondUserId),
  ]);

  send.mockResolvedValueOnce(new Response(null, { status: 200 }));
  await remove(firstLeader).expect(204, '');
  for (let count = 1; count < 20; count++) {
    await remove(firstLeader).expect(404);
  }
  await remove(firstLeader)
    .expect(429)
    .expect('Cache-Control', 'no-store')
    .expect('Retry-After', /^\d+$/)
    .expect(hasError('too_many_requests'));
  await remove(secondUser).expect(403).expect(hasError('forbidden'));
});

async function login(userId: string) {
  const { test } = await testAuth.$context;
  const {
    cookies: [session],
  } = await test.login({ userId });
  return `${session.name}=${session.value}`;
}

function transfer(cookie: string, userId = memberId) {
  return write('post', `${path}/leader`, cookie).send({ userId });
}

function remove(cookie: string, userId = memberId) {
  return write('delete', `${path}/members/${userId}`, cookie);
}

function write(method: 'post' | 'delete', url: string, cookie: string) {
  return request(app)
    [method](url)
    .set('Cookie', cookie)
    .set('Origin', authOrigin);
}

function hasError(error: string) {
  return ({ body }: { body: unknown }) => expect(body).toMatchObject({ error });
}
