import request from 'supertest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { loginCookie } from '../../../test/login.js';
import {
  adminId,
  cleanUp,
  createTeam,
  deadline,
  github,
  mockGitHub,
  prefix,
  setDeadline,
  sha,
  slowAnswers,
} from '../../../test/repo-snapshot.js';
import { app } from '../../app.js';
import { authOrigin } from '../../lib/auth.js';
import { db } from '../../lib/db.js';
import { deleteAccount } from '../../services/delete-account.js';
import { recordSnapshots } from '../../services/repo-snapshot.js';

const participantId = `${prefix}-participant`;
const path = '/api/admin/snapshot';
const oldSha = 'b'.repeat(40);
let adminCookie: string;

type TeamBody = {
  team: { project: { snapshotSha: string | null; snapshotAt: string | null } };
};

beforeEach(async () => {
  await cleanUp();
  mockGitHub();
  await db.user.createMany({
    data: [adminId, participantId].map((id) => ({
      id,
      name: 'Test user',
      email: `${id}@example.com`,
      role: id === adminId ? 'admin' : 'participant',
    })),
  });
  adminCookie = await loginCookie(adminId);
});

afterEach(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await cleanUp();
});

function runSnapshot() {
  return request(app)
    .post(path)
    .set('Origin', authOrigin)
    .set('Cookie', adminCookie);
}

async function getProject(teamId: string) {
  const response = await request(app).get(`/api/teams/${teamId}`).expect(200);
  return (response.body as TeamBody).team.project;
}

function findReplacedCommits() {
  return db.adminLog.findMany({ where: { adminId, action: 'team.update' } });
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
    .set('Cookie', await loginCookie(participantId))
    .expect(403, { error: 'forbidden', message: 'Admin access is required.' });
  expect(github).not.toHaveBeenCalled();
});

it('requires the site origin and no body', async () => {
  await setDeadline(deadline);
  await request(app).post(path).set('Cookie', adminCookie).expect(403);
  await runSnapshot().send({ force: true }).expect(400);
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
  for (const repo of ['empty', 'empty-repo', 'broken', 'offline']) {
    await createTeam(repo);
  }

  const snapshot = {
    deadline: deadline.toISOString(),
    recorded: 1,
    withoutRepo: 1,
    failed: [
      ['missing', 'repo_not_found'],
      ['empty', 'no_commits'],
      ['empty-repo', 'no_commits'],
      ['broken', 'github_error'],
      ['offline', 'github_error'],
    ].map(([repo, reason]) => ({
      teamId: `${prefix}-${repo}`,
      name: `Team ${repo}`,
      reason,
    })),
  };
  await runSnapshot().expect(200, { snapshot });
  // GitHub includes a commit made exactly at `until`.
  const [url, init] = github.mock.calls[0];
  expect(url).toBe(
    'https://api.github.com/repos/owner/ok/commits?until=2026-02-01T17%3A59%3A59.999Z&per_page=1',
  );
  expect(init?.headers).not.toHaveProperty('Authorization');

  const project = await getProject(okId);
  expect(project.snapshotSha).toBe(sha);
  expect(Date.parse(project.snapshotAt ?? '')).toBeGreaterThan(
    Date.now() - 60_000,
  );
  // A failure keeps the earlier snapshot.
  expect(await getProject(missingId)).toMatchObject({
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

it('logs the commit a run replaced, not a first or an unchanged one', async () => {
  await setDeadline(deadline);
  const teamId = await createTeam('ok', oldSha);
  const earlierRepo = 'https://github.com/owner/earlier';
  await db.team.update({
    where: { id: teamId },
    data: { snapshotRepoUrl: earlierRepo },
  });
  await createTeam('also-ok', sha);
  await createTeam('ok.git');

  await recordSnapshots(deadline, adminId);
  await recordSnapshots(deadline, adminId);

  expect(await findReplacedCommits()).toMatchObject([
    {
      targetId: teamId,
      before: {
        memberIds: [teamId],
        project: { repoUrl: earlierRepo, snapshotSha: oldSha },
      },
      after: {
        memberIds: [teamId],
        project: { repoUrl: 'https://github.com/owner/ok', snapshotSha: sha },
      },
    },
  ]);
});

it('logs the commit that another run saved meanwhile', async () => {
  await setDeadline(deadline);
  await createTeam('slow');
  const slowRun = recordSnapshots(deadline, adminId);
  await vi.waitFor(() => expect(slowAnswers).toHaveLength(1));
  const fastRun = recordSnapshots(deadline, adminId);
  await vi.waitFor(() => expect(slowAnswers).toHaveLength(2));
  slowAnswers[1](Response.json([{ sha: oldSha }]));
  await fastRun;
  slowAnswers[0](Response.json([{ sha }]));
  await slowRun;

  expect(await findReplacedCommits()).toMatchObject([
    {
      before: { project: { snapshotSha: oldSha } },
      after: { project: { snapshotSha: sha } },
    },
  ]);
});

it('clears a replaced commit from the log with the account of the only member', async () => {
  await setDeadline(deadline);
  const userId = await createTeam('ok', oldSha);
  await recordSnapshots(deadline, adminId);

  await deleteAccount({ userId, adminId });

  const project = { repoUrl: '[deleted]', snapshotSha: '[deleted]' };
  expect(await findReplacedCommits()).toMatchObject([
    { before: { project }, after: { project } },
  ]);
});

it('asks for commits before a deadline with milliseconds', async () => {
  await createTeam('ok');
  await recordSnapshots(new Date('2026-02-01T18:00:00.500Z'), adminId).catch(
    () => undefined,
  );
  expect(github.mock.calls[0][0]).toContain(
    'until=2026-02-01T18%3A00%3A00.499Z',
  );
});

it('sends GITHUB_TOKEN when it is set', async () => {
  vi.stubEnv('GITHUB_TOKEN', 'test-token');
  await setDeadline(deadline);
  await createTeam('ok');

  await runSnapshot();

  const [, init] = github.mock.calls[0];
  expect(init?.headers).toHaveProperty('Authorization', 'Bearer test-token');
});

it('looks up a repo URL that ends in .git', async () => {
  await setDeadline(deadline);
  const teamId = await createTeam('ok.git');

  const response = await runSnapshot().expect(200);

  expect(response.body).toMatchObject({ snapshot: { recorded: 1 } });
  expect(github.mock.calls[0][0]).toMatch(
    /^https:\/\/api\.github\.com\/repos\/owner\/ok\/commits\?/,
  );
  const team = await db.team.findUniqueOrThrow({ where: { id: teamId } });
  expect(team.snapshotSha).toBe(sha);
});

it.each(['limited', 'retry-after', 'secondary', 'too-many'])(
  'reports a %s answer as rate limited and stops asking GitHub',
  async (repo) => {
    await setDeadline(deadline);
    await createTeam(repo);
    await createTeam('ok');

    const snapshot = await recordSnapshots(deadline, adminId);

    expect(snapshot.failed.map(({ reason }) => reason)).toEqual([
      'rate_limited',
      'rate_limited',
    ]);
    expect(github).toHaveBeenCalledTimes(1);
  },
);

it('shows a snapshot only with the repo it was taken from', async () => {
  await setDeadline(deadline);
  const teamId = await createTeam('ok');
  await recordSnapshots(deadline, adminId);

  const team = { where: { id: teamId } };
  await db.team.update({
    ...team,
    data: { repoUrl: 'https://github.com/o/x' },
  });
  expect(await getProject(teamId)).toMatchObject({
    snapshotSha: null,
    snapshotAt: null,
  });
  await db.team.update({ ...team, data: { repoUrl: null } });
  expect((await getProject(teamId)).snapshotSha).toBeNull();
  await db.team.update({
    ...team,
    data: { repoUrl: 'https://github.com/owner/ok' },
  });
  expect((await getProject(teamId)).snapshotSha).toBe(sha);
});

it('skips a team whose repo changed during the run', async () => {
  await setDeadline(deadline);
  const teamId = await createTeam('slow');
  const run = recordSnapshots(deadline, adminId);
  await vi.waitFor(() => expect(slowAnswers).toHaveLength(1));

  await db.team.update({
    where: { id: teamId },
    data: { repoUrl: 'https://github.com/owner/other' },
  });
  slowAnswers[0](Response.json([{ sha }]));

  expect(await run).toMatchObject({ recorded: 0 });
  const team = await db.team.findUniqueOrThrow({ where: { id: teamId } });
  expect(team.snapshotSha).toBeNull();
});

it('saves nothing when the deadline moved during the run', async () => {
  await setDeadline(deadline);
  const teamId = await createTeam('slow');
  const oldRun = runSnapshot().then((response) => response);
  await vi.waitFor(() => expect(slowAnswers).toHaveLength(1));

  const newDeadline = new Date(deadline.getTime() + 60_000);
  await setDeadline(newDeadline);
  const newRun = recordSnapshots(newDeadline, adminId);
  await vi.waitFor(() => expect(slowAnswers).toHaveLength(2));
  slowAnswers[1](Response.json([{ sha }]));
  await newRun;
  slowAnswers[0](Response.json([{ sha: oldSha }]));

  expect((await oldRun).body).toEqual({
    error: 'submission_deadline_changed',
    message: 'The submission deadline changed during the run. Run it again.',
  });
  const team = await db.team.findUniqueOrThrow({ where: { id: teamId } });
  expect(team.snapshotSha).toBe(sha);
  const entries = await db.adminLog.findMany({ where: { adminId } });
  expect(entries).toMatchObject([{ targetId: newDeadline.toISOString() }]);
});

// Keep last: earlier runs in this file count toward the limit.
it('rate-limits manual runs', async () => {
  await setDeadline(deadline);
  for (let i = 0; i < 10; i++) {
    await runSnapshot();
  }
  await runSnapshot().expect(429, {
    error: 'too_many_requests',
    message: 'Try again later.',
  });
});
