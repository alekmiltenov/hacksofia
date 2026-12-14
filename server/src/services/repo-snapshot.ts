import { z } from 'zod';
import { db } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import { logger } from '../lib/logger.js';
import { writeAdminLog } from './admin-log.js';

type FailureReason =
  'repo_not_found' | 'no_commits' | 'rate_limited' | 'github_error';

// The admin log actor of automatic runs. No account has this id.
const SYSTEM_ACTOR = 'system';
const CHECK_INTERVAL_MS = 60_000;
const GITHUB_TIMEOUT_MS = 10_000;
const commitsResponse = z.array(
  z.object({ sha: z.string().regex(/^[\da-f]{40}$/) }),
);

export async function getPassedDeadline(): Promise<Date> {
  const deadline = await getDeadline();
  if (!deadline) {
    throw new AppError(
      409,
      'submission_deadline_not_set',
      'Set the submission deadline first.',
    );
  }
  if (deadline > new Date()) {
    throw new AppError(
      409,
      'submission_deadline_not_passed',
      'The submission deadline has not passed yet.',
    );
  }
  return deadline;
}

export async function recordSnapshots(deadline: Date, adminId: string) {
  const teams = await db.team.findMany({
    select: { id: true, name: true, repoUrl: true },
    orderBy: { createdAt: 'asc' },
  });
  let recorded = 0;
  let withoutRepo = 0;
  const failed: { teamId: string; name: string; reason: FailureReason }[] = [];
  for (const team of teams) {
    if (!team.repoUrl) {
      withoutRepo++;
      continue;
    }
    const commit = await getLastCommit(team.repoUrl, deadline);
    if ('reason' in commit) {
      // A failure keeps the team's earlier snapshot.
      failed.push({ teamId: team.id, name: team.name, reason: commit.reason });
      continue;
    }
    await db.team.updateMany({
      where: { id: team.id },
      data: { snapshotSha: commit.sha, snapshotAt: new Date() },
    });
    recorded++;
  }

  const snapshot = {
    deadline: deadline.toISOString(),
    recorded,
    withoutRepo,
    failed,
  };
  await writeAdminLog(db, {
    adminId,
    action: 'snapshot.run',
    targetType: 'snapshot',
    targetId: snapshot.deadline,
    before: null,
    after: snapshot,
  });
  return snapshot;
}

// Runs the snapshot once per deadline after it passes. The SnapshotRun row
// claims the deadline, so neither a later tick nor a restart repeats it.
export async function runDueSnapshot(): Promise<void> {
  const deadline = await getDeadline();
  if (!deadline || deadline > new Date()) {
    return;
  }
  const { count } = await db.snapshotRun.createMany({
    data: { deadline },
    skipDuplicates: true,
  });
  if (count === 1) {
    await recordSnapshots(deadline, SYSTEM_ACTOR);
  }
}

export function startSnapshotTimer(): void {
  setInterval(() => {
    runDueSnapshot().catch((error: unknown) => {
      logger.error({ err: error }, 'Automatic repo snapshot failed');
    });
  }, CHECK_INTERVAL_MS).unref();
}

async function getDeadline(): Promise<Date | null> {
  const settings = await db.settings.findUnique({
    where: { id: 1 },
    select: { submissionDeadline: true },
  });
  return settings?.submissionDeadline ?? null;
}

async function getLastCommit(
  repoUrl: string,
  deadline: Date,
): Promise<{ sha: string } | { reason: FailureReason }> {
  const repoPath = new URL(repoUrl).pathname;
  const until = encodeURIComponent(deadline.toISOString());
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'HackSofia',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  const token = process.env.GITHUB_TOKEN?.trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(
      `https://api.github.com/repos${repoPath}/commits?until=${until}&per_page=1`,
      { headers, signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS) },
    );
  } catch (error) {
    logger.warn({ err: error, repoUrl }, 'GitHub request failed');
    return { reason: 'github_error' };
  }

  // Private repos also answer 404.
  if (response.status === 404) {
    return { reason: 'repo_not_found' };
  }
  // GitHub answers 409 for an empty repo.
  if (response.status === 409) {
    return { reason: 'no_commits' };
  }
  if (
    response.status === 429 ||
    (response.status === 403 &&
      (response.headers.get('x-ratelimit-remaining') === '0' ||
        response.headers.has('retry-after')))
  ) {
    return { reason: 'rate_limited' };
  }
  if (!response.ok) {
    return { reason: 'github_error' };
  }
  const commits = commitsResponse.safeParse(
    await response.json().catch(() => null),
  );
  if (!commits.success) {
    return { reason: 'github_error' };
  }
  const [commit] = commits.data;
  return commit ? { sha: commit.sha } : { reason: 'no_commits' };
}
