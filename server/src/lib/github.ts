import { z } from 'zod';
import { logger } from './logger.js';

export type FailureReason =
  'repo_not_found' | 'no_commits' | 'rate_limited' | 'github_error';
export type LastCommit = { sha: string } | { reason: FailureReason };

const GITHUB_TIMEOUT_MS = 10_000;
const commitsResponse = z.array(
  z.object({ sha: z.string().regex(/^[\da-f]{40}$/) }),
);
const errorResponse = z.object({ message: z.string() });

// The newest commit on the repo's default branch before the deadline.
export async function getLastCommit(
  repoUrl: string,
  deadline: Date,
): Promise<LastCommit> {
  // The commits API answers 404 for the ".git" form of a repo URL.
  const repoPath = new URL(repoUrl).pathname.replace(/\.git$/i, '');
  // GitHub includes commits made exactly at `until`; only earlier ones count.
  const until = new Date(deadline.getTime() - 1).toISOString();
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
      `https://api.github.com/repos${repoPath}/commits?until=${encodeURIComponent(until)}&per_page=1`,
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
  if (await isRateLimit(response)) {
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

// Secondary rate limits can answer 403 with only a message.
async function isRateLimit(response: Response): Promise<boolean> {
  if (response.status === 429) {
    return true;
  }
  if (response.status !== 403) {
    return false;
  }
  if (
    response.headers.get('x-ratelimit-remaining') === '0' ||
    response.headers.has('retry-after')
  ) {
    return true;
  }
  const body = errorResponse.safeParse(await response.json().catch(() => null));
  return body.success && /rate limit/i.test(body.data.message);
}
