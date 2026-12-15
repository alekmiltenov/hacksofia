import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  adminId,
  cleanUp,
  createTeam,
  deadline,
  github,
  mockGitHub,
  setDeadline,
  sha,
  slowAnswers,
} from '../../test/repo-snapshot.js';
import { db } from '../lib/db.js';
import { recordSnapshots, runDueSnapshot } from './repo-snapshot.js';

const STALE_CLAIM_MS = 15 * 60_000;
const systemRuns = { where: { adminId: 'system', action: 'snapshot.run' } };

beforeEach(async () => {
  await cleanUp();
  mockGitHub();
});

afterEach(async () => {
  vi.unstubAllGlobals();
  await cleanUp();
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
  expect(await db.adminLog.findMany(systemRuns)).toMatchObject([
    { targetId: deadline.toISOString() },
  ]);

  const movedDeadline = new Date(deadline.getTime() + 60_000);
  await setDeadline(movedDeadline);
  await runDueSnapshot();
  await runDueSnapshot();
  expect(github).toHaveBeenCalledTimes(2);
  expect(await db.adminLog.count(systemRuns)).toBe(2);
});

it('runs again for an earlier deadline the deadline went back to', async () => {
  await createTeam('ok');
  const movedDeadline = new Date(deadline.getTime() + 60_000);
  for (const next of [deadline, movedDeadline, deadline]) {
    await setDeadline(next);
    await runDueSnapshot();
    await runDueSnapshot();
  }

  expect(github).toHaveBeenCalledTimes(3);
  expect(await db.adminLog.count(systemRuns)).toBe(3);
  expect(await db.snapshotRun.count()).toBe(1);
});

it('runs again for an earlier deadline after a run by hand for a later one', async () => {
  await createTeam('ok');
  await setDeadline(deadline);
  await runDueSnapshot();
  const movedDeadline = new Date(deadline.getTime() + 60_000);
  await setDeadline(movedDeadline);
  await recordSnapshots(movedDeadline, adminId);

  await setDeadline(deadline);
  await runDueSnapshot();

  expect(await db.adminLog.count(systemRuns)).toBe(2);
});

it('runs again after a restart stopped the run', async () => {
  const teamId = await createTeam('ok');
  await setDeadline(deadline);
  // A run that is still going is left alone.
  await db.snapshotRun.create({
    data: { deadline, claimedAt: new Date(Date.now() - 60_000) },
  });
  await runDueSnapshot();
  expect(github).not.toHaveBeenCalled();

  // A restart left this claim unfinished.
  await db.snapshotRun.update({
    where: { deadline },
    data: { claimedAt: new Date(Date.now() - STALE_CLAIM_MS - 1000) },
  });
  await runDueSnapshot();
  await runDueSnapshot();

  expect(github).toHaveBeenCalledTimes(1);
  const team = await db.team.findUniqueOrThrow({ where: { id: teamId } });
  expect(team.snapshotSha).toBe(sha);
  expect(await db.adminLog.count(systemRuns)).toBe(1);
  const run = await db.snapshotRun.findUniqueOrThrow({ where: { deadline } });
  expect(run.finishedAt).not.toBeNull();
});

it('saves only the run that took over a stalled claim', async () => {
  const teamId = await createTeam('slow');
  await setDeadline(deadline);
  const stalledRun = runDueSnapshot();
  await vi.waitFor(() => expect(slowAnswers).toHaveLength(1));

  await db.snapshotRun.update({
    where: { deadline },
    data: { claimedAt: new Date(Date.now() - STALE_CLAIM_MS - 1000) },
  });
  const newRun = runDueSnapshot();
  await vi.waitFor(() => expect(slowAnswers).toHaveLength(2));
  slowAnswers[1](Response.json([{ sha }]));
  await newRun;
  slowAnswers[0](Response.json([{ sha: 'b'.repeat(40) }]));

  await expect(stalledRun).rejects.toThrow('took over');
  const team = await db.team.findUniqueOrThrow({ where: { id: teamId } });
  expect(team.snapshotSha).toBe(sha);
  expect(await db.adminLog.count(systemRuns)).toBe(1);
});

it('saves teams in id order while asking GitHub in creation order', async () => {
  // The first team created has the last id.
  const lastId = await createTeam('ok');
  const firstId = await createTeam('also-ok');
  expect(firstId < lastId).toBe(true);
  await setDeadline(deadline);

  // Another change locks both teams in id order while the run waits for the first.
  let run: Promise<void> | undefined;
  await db.$transaction(async (tx) => {
    await tx.team.update({ where: { id: firstId }, data: { name: 'Held' } });
    run = runDueSnapshot();
    await vi.waitFor(async () => {
      const waiting = await db.$queryRaw<unknown[]>`
        SELECT 1 FROM pg_stat_activity
        WHERE datname = current_database() AND wait_event_type = 'Lock'
          AND query LIKE '%"Team"%'`;
      expect(waiting).toHaveLength(1);
    });
    await tx.team.update({ where: { id: lastId }, data: { name: 'Moved' } });
  });
  await run;
  expect(github.mock.calls.map(([url]) => url as string)).toEqual([
    expect.stringContaining('/owner/ok/'),
    expect.stringContaining('/owner/also-ok/'),
  ]);
});
