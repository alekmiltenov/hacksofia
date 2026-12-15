import type { Prisma } from '../generated/prisma/client.js';
import { db } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import {
  getLastCommit,
  type FailureReason,
  type LastCommit,
} from '../lib/github.js';
import { logger } from '../lib/logger.js';
import { writeAdminLog } from './admin-log.js';

type Team = { id: string; name: string; repoUrl: string | null };
type Commit = { teamId: string; repoUrl: string; sha: string };
type Failure = { teamId: string; name: string; reason: FailureReason };

// The admin log actor of automatic runs. No account has this id.
const SYSTEM_ACTOR = 'system';
const CHECK_INTERVAL_MS = 60_000;
// An automatic run unfinished after this long stopped (a restart), so a later
// tick runs it again.
const STALE_CLAIM_MS = 15 * 60_000;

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

// Asks GitHub first, then saves every result and the log entry in one
// transaction, so a run that stops halfway leaves nothing behind.
export async function recordSnapshots(
  deadline: Date,
  adminId: string,
  claimedAt?: Date,
) {
  const teams = await db.team.findMany({
    select: { id: true, name: true, repoUrl: true },
    orderBy: { createdAt: 'asc' },
  });
  const { commits, failed } = await getCommits(teams, deadline);
  return db.$transaction(async (tx) => {
    await lockDeadline(tx, deadline);
    if (claimedAt) {
      await finishClaim(tx, deadline, claimedAt);
    }
    // So going back to an earlier deadline runs it again.
    await tx.snapshotRun.deleteMany({ where: { deadline: { not: deadline } } });
    let recorded = 0;
    const snapshotAt = new Date();
    // Locks teams by id, like every other change that locks several, so two
    // of them can't wait for each other.
    commits.sort((a, b) => (a.teamId < b.teamId ? -1 : 1));
    for (const commit of commits) {
      recorded += await saveCommit(tx, commit, snapshotAt, adminId);
    }
    const snapshot = {
      deadline: deadline.toISOString(),
      recorded,
      withoutRepo: teams.filter((team) => !team.repoUrl).length,
      failed,
    };
    await writeAdminLog(tx, {
      adminId,
      action: 'snapshot.run',
      targetType: 'snapshot',
      targetId: snapshot.deadline,
      before: null,
      after: snapshot,
    });
    return snapshot;
  });
}

// A failed team keeps its earlier snapshot. A team whose repo changed during
// the run, or that was deleted, gets nothing. Returns how many teams it saved.
async function saveCommit(
  tx: Prisma.TransactionClient,
  { teamId, repoUrl, sha }: Commit,
  snapshotAt: Date,
  adminId: string,
) {
  // A first snapshot replaces nothing: null doesn't match `not`.
  const replaced = await tx.team.findFirst({
    where: { id: teamId, snapshotSha: { not: sha } },
    select: {
      snapshotRepoUrl: true,
      snapshotSha: true,
      members: { select: { id: true } },
    },
  });
  const { count } = await tx.team.updateMany({
    where: { id: teamId, repoUrl },
    data: { snapshotSha: sha, snapshotRepoUrl: repoUrl, snapshotAt },
  });
  if (count && replaced) {
    // Deleting the account of a team's only member clears the entries that
    // list that member, so this one lists the members too.
    const memberIds = replaced.members.map(({ id }) => id);
    await writeAdminLog(tx, {
      adminId,
      action: 'team.update',
      targetType: 'team',
      targetId: teamId,
      before: {
        memberIds,
        project: {
          repoUrl: replaced.snapshotRepoUrl,
          snapshotSha: replaced.snapshotSha,
        },
      },
      after: { memberIds, project: { repoUrl, snapshotSha: sha } },
    });
  }
  return count;
}

// Runs the snapshot once per deadline after it passes, also across restarts.
export async function runDueSnapshot(): Promise<void> {
  const deadline = await getDeadline();
  if (!deadline || deadline > new Date()) {
    return;
  }
  const claimedAt = await claimRun(deadline);
  if (claimedAt) {
    await recordSnapshots(deadline, SYSTEM_ACTOR, claimedAt);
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

// The lock makes a deadline change wait until this run has saved, so an older
// run can't overwrite the results of a newer deadline.
async function lockDeadline(tx: Prisma.TransactionClient, deadline: Date) {
  const [settings] = await tx.$queryRaw<
    { submissionDeadline: Date | null }[]
  >`SELECT "submissionDeadline" FROM "Settings" WHERE id = 1 FOR UPDATE`;
  if (settings?.submissionDeadline?.getTime() !== deadline.getTime()) {
    throw new AppError(
      409,
      'submission_deadline_changed',
      'The submission deadline changed during the run. Run it again.',
    );
  }
}

// One SnapshotRun row per deadline. Returns the claim time when this process
// should run: a new claim, or one a stopped run left unfinished.
async function claimRun(deadline: Date): Promise<Date | null> {
  const claimedAt = new Date();
  const created = await db.snapshotRun.createMany({
    data: { deadline, claimedAt },
    skipDuplicates: true,
  });
  if (created.count) {
    return claimedAt;
  }
  const takenOver = await db.snapshotRun.updateMany({
    where: {
      deadline,
      finishedAt: null,
      claimedAt: { lt: new Date(claimedAt.getTime() - STALE_CLAIM_MS) },
    },
    data: { claimedAt },
  });
  return takenOver.count ? claimedAt : null;
}

async function finishClaim(
  tx: Prisma.TransactionClient,
  deadline: Date,
  claimedAt: Date,
) {
  const { count } = await tx.snapshotRun.updateMany({
    where: { deadline, claimedAt, finishedAt: null },
    data: { finishedAt: new Date() },
  });
  if (!count) {
    throw new Error('Another process took over the automatic snapshot.');
  }
}

async function getCommits(teams: Team[], deadline: Date) {
  const commits: Commit[] = [];
  const failed: Failure[] = [];
  let isRateLimited = false;
  for (const { id, name, repoUrl } of teams) {
    if (!repoUrl) {
      continue;
    }
    // After a rate limit, GitHub wants no requests until it resets.
    const commit: LastCommit = isRateLimited
      ? { reason: 'rate_limited' }
      : await getLastCommit(repoUrl, deadline);
    if ('sha' in commit) {
      commits.push({ teamId: id, repoUrl, sha: commit.sha });
    } else {
      isRateLimited = commit.reason === 'rate_limited';
      failed.push({ teamId: id, name, reason: commit.reason });
    }
  }
  return { commits, failed };
}
