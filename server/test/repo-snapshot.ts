import { randomUUID } from 'node:crypto';
import { vi } from 'vitest';
import { db } from '../src/lib/db.js';

export const prefix = randomUUID();
export const adminId = `${prefix}-admin`;
export const deadline = new Date('2026-02-01T18:00:00.000Z');
export const sha = 'a'.repeat(40);
export const github = vi.fn<typeof fetch>();
// Answers for the "slow" repo, released by the test in call order.
export const slowAnswers: ((response: Response) => void)[] = [];
let teamCount = 0;

// Each team's repo name picks the GitHub answer below.
const repos: Record<string, () => Response | Promise<Response>> = {
  ok: () => Response.json([{ sha }]),
  'also-ok': () => Response.json([{ sha }]),
  missing: () => Response.json({ message: 'Not Found' }, { status: 404 }),
  empty: () => Response.json([]),
  'empty-repo': () => Response.json({}, { status: 409 }),
  limited: () =>
    Response.json(
      {},
      { status: 403, headers: { 'x-ratelimit-remaining': '0' } },
    ),
  'retry-after': () =>
    Response.json({}, { status: 403, headers: { 'retry-after': '60' } }),
  secondary: () =>
    Response.json(
      { message: 'You have exceeded a secondary rate limit.' },
      { status: 403 },
    ),
  'too-many': () => Response.json({}, { status: 429 }),
  broken: () => Response.json({}, { status: 502 }),
  offline: () => {
    throw new TypeError('fetch failed');
  },
  slow: () => new Promise((resolve) => slowAnswers.push(resolve)),
};

export function mockGitHub() {
  slowAnswers.length = 0;
  vi.stubGlobal(
    'fetch',
    github.mockReset().mockImplementation(async (url) => {
      const repo = new URL(url as string).pathname.split('/')[3];
      return repos[repo]();
    }),
  );
}

export async function cleanUp() {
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

export async function createTeam(repo: string | null, snapshotSha?: string) {
  const id = `${prefix}-${repo ?? 'none'}`;
  const repoUrl = repo && `https://github.com/owner/${repo}`;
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
        repoUrl,
        snapshotSha,
        snapshotRepoUrl: snapshotSha && repoUrl,
        snapshotAt: snapshotSha && new Date(0),
      },
    });
    await tx.user.update({ where: { id }, data: { teamId: id } });
  });
  return id;
}

export function setDeadline(submissionDeadline: Date) {
  return db.settings.upsert({
    where: { id: 1 },
    create: { submissionDeadline },
    update: { submissionDeadline },
  });
}
