import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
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
import { runDueSnapshot } from './repo-snapshot.js';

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
