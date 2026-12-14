import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { login } from '../../../test/join-requests.js';
import { app } from '../../app.js';
import { authOrigin } from '../../lib/auth.js';
import { db } from '../../lib/db.js';
import { runDueSnapshot } from '../../services/repo-snapshot.js';

const prefix = randomUUID();
const adminId = `${prefix}-admin`;
const participantId = `${prefix}-participant`;
const path = '/api/admin/snapshot';
const deadline = new Date('2026-02-01T18:00:00.000Z');
const sha = 'a'.repeat(40);
const oldSha = 'b'.repeat(40);
const github = vi.fn<typeof fetch>();
let teamCount = 0;
let adminCookie: string;

type TeamBody = {
  team: { project: { snapshotSha: string | null; snapshotAt: string | null } };
};

// Each team's repo name picks the GitHub answer below.
const repos: Record<string, () => Response> = {
  ok: () => Response.json([{ sha }]),
  missing: () => Response.json({ message: 'Not Found' }, { status: 404 }),
  empty: () => Response.json([]),
  'empty-repo': () => Response.json({}, { status: 409 }),
  limited: () =>
    Response.json(
      {},
      { status: 403, headers: { 'x-ratelimit-remaining': '0' } },
    ),
  'too-many': () => Response.json({}, { status: 429 }),
  broken: () => Response.json({}, { status: 502 }),
  offline: () => {
    throw new TypeError('fetch failed');
  },
};

beforeEach(async () => {
  await cleanUp();
  vi.stubGlobal(
    'fetch',
    github.mockReset().mockImplementation(
      (url) =>
        new Promise((resolve) => {
          const repo = new URL(url as string).pathname.split('/')[3];
          resolve(repos[repo]());
        }),
    ),
  );
  await db.user.createMany({
    data: [adminId, participantId].map((id) => ({
      id,
      name: 'Test user',
      email: `${id}@example.com`,
      role: id === adminId ? 'admin' : 'participant',
    })),
  });
  adminCookie = await login(adminId);
});

afterEach(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await cleanUp();
});

async function cleanUp() {
  await db.$transaction([
    db.adminLog.deleteMany({
      where: { adminId: { in: [adminId, 'system'] } },
    }),
    db.team.deleteMany({ where: { leaderId: { startsWith: prefix } } }),
    db.user.deleteMany({ where: { id: { startsWith: prefix } } }),
    db.settings.deleteMany({ where: { id: 1 } }),
    db.snapshotRun.deleteMany(),
  ]);
}

async function createTeam(repo: string | null, snapshotSha?: string) {
  const id = `${prefix}-${repo ?? 'none'}`;
  await db.$transaction(async (tx) => {
    await tx.user.create({
      data: { id, name: 'Leader', email: `${id}@example.com` },
    });
    await tx.team.create({
      data: {
        id,
        name: `Team ${repo ?? 'none'}`,
        leaderId: id,
        inviteToken: id,
        // Distinct times keep the run's team order fixed.
        createdAt: new Date(Date.UTC(2026, 0, 1) + teamCount++),
        repoUrl: repo && `https://github.com/owner/${repo}`,
        snapshotSha,
        snapshotAt: snapshotSha && new Date(0),
      },
    });
    await tx.user.update({ where: { id }, data: { teamId: id } });
  });
  return id;
}

function setDeadline(submissionDeadline: Date) {
  return db.settings.upsert({
    where: { id: 1 },
    create: { submissionDeadline },
    update: { submissionDeadline },
  });
}

function runSnapshot() {
  return request(app)
    .post(path)
    .set('Origin', authOrigin)
    .set('Cookie', adminCookie);
}

it('rejects visitors and participants', async () => {
  await setDeadline(deadline);
  await request(app).post(path).set('Origin', authOrigin).expect(401, {
    error: 'not_logged_in',
    message: 'Sign in to access the admin API.',
  });
  await request(app)
    .post(path)
    .set('Origin', authOrigin)
    .set('Cookie', await login(participantId))
    .expect(403, { error: 'forbidden', message: 'Admin access is required.' });
  expect(github).not.toHaveBeenCalled();
});

it('requires the site origin and no body', async () => {
  await setDeadline(deadline);
  await request(app).post(path).set('Cookie', adminCookie).expect(403);
  await request(app)
    .post(path)
    .set('Origin', authOrigin)
    .set('Cookie', adminCookie)
    .send({ force: true })
    .expect(400);
  expect(github).not.toHaveBeenCalled();
});

it('rejects a missing or future deadline', async () => {
  await createTeam('ok');
  await runSnapshot().expect(409, {
    error: 'submission_deadline_not_set',
    message: 'Set the submission deadline first.',
  });

  await setDeadline(new Date(Date.now() + 60_000));
  await runSnapshot().expect(409, {
    error: 'submission_deadline_not_passed',
    message: 'The submission deadline has not passed yet.',
  });
  expect(github).not.toHaveBeenCalled();
});

it('records each team and reports the ones that failed', async () => {
  await setDeadline(deadline);
  const okId = await createTeam('ok');
  const missingId = await createTeam('missing', oldSha);
  await createTeam(null);
  const failing = ['empty', 'empty-repo', 'limited', 'too-many', 'broken'];
  for (const repo of failing) {
    await createTeam(repo);
  }
  await createTeam('offline');

  const snapshot = {
    deadline: deadline.toISOString(),
    recorded: 1,
    withoutRepo: 1,
    failed: [
      ['missing', 'repo_not_found'],
      ['empty', 'no_commits'],
      ['empty-repo', 'no_commits'],
      ['limited', 'rate_limited'],
      ['too-many', 'rate_limited'],
      ['broken', 'github_error'],
      ['offline', 'github_error'],
    ].map(([repo, reason]) => ({
      teamId: `${prefix}-${repo}`,
      name: `Team ${repo}`,
      reason,
    })),
  };
  await runSnapshot().expect(200, { snapshot });
  const until = encodeURIComponent(deadline.toISOString());
  const [url, init] = github.mock.calls[0];
  expect(url).toBe(
    `https://api.github.com/repos/owner/ok/commits?until=${until}&per_page=1`,
  );
  expect(init?.headers).not.toHaveProperty('Authorization');

  const team = await request(app).get(`/api/teams/${okId}`).expect(200);
  const { project } = (team.body as TeamBody).team;
  expect(project.snapshotSha).toBe(sha);
  expect(Date.parse(project.snapshotAt ?? '')).toBeGreaterThan(
    Date.now() - 60_000,
  );
  // A failure keeps the earlier snapshot.
  const missing = await request(app).get(`/api/teams/${missingId}`);
  expect((missing.body as TeamBody).team.project).toMatchObject({
    snapshotSha: oldSha,
    snapshotAt: new Date(0).toISOString(),
  });

  const entries = await db.adminLog.findMany({ where: { adminId } });
  expect(entries).toMatchObject([
    {
      action: 'snapshot.run',
      targetType: 'snapshot',
      targetId: deadline.toISOString(),
      before: null,
      after: snapshot,
    },
  ]);
});

it('sends GITHUB_TOKEN when it is set', async () => {
  vi.stubEnv('GITHUB_TOKEN', 'test-token');
  await setDeadline(deadline);
  await createTeam('ok');

  await runSnapshot();

  const [, init] = github.mock.calls[0];
  expect(init?.headers).toHaveProperty('Authorization', 'Bearer test-token');
});

it('runs automatically once per deadline', async () => {
  const teamId = await createTeam('ok');
  await setDeadline(new Date(Date.now() + 60_000));
  await runDueSnapshot();
  expect(github).not.toHaveBeenCalled();

  await setDeadline(deadline);
  await runDueSnapshot();
  await runDueSnapshot();
  expect(github).toHaveBeenCalledTimes(1);
  const team = await db.team.findUniqueOrThrow({ where: { id: teamId } });
  expect(team.snapshotSha).toBe(sha);

  const log = await request(app)
    .get('/api/admin/log')
    .set('Cookie', adminCookie)
    .expect(200);
  expect((log.body as { entries: unknown[] }).entries).toContainEqual(
    expect.objectContaining({
      adminId: 'system',
      adminName: null,
      action: 'snapshot.run',
      targetId: deadline.toISOString(),
    }),
  );

  const movedDeadline = new Date(deadline.getTime() + 60_000);
  await setDeadline(movedDeadline);
  await runDueSnapshot();
  await runDueSnapshot();
  expect(github).toHaveBeenCalledTimes(2);
  expect(
    await db.adminLog.count({
      where: { adminId: 'system', action: 'snapshot.run' },
    }),
  ).toBe(2);
});
