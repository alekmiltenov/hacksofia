import { createHash } from 'node:crypto';
import request from 'supertest';
import { expect, it, vi } from 'vitest';
import {
  callbackPath,
  completeGoogle,
  email,
  expectGoogleFailure,
  fetchProvider,
  getFetchUrl,
  sessionCookie,
  startGoogle,
  startPath,
  tokenEndpoint,
} from '../../test/google-sign-in.js';
import { app } from '../app.js';
import { authOrigin } from '../lib/auth.js';
import { authDatabase, googleSignInDatabase } from '../lib/auth-database.js';
import { db } from '../lib/db.js';
import { logger } from '../lib/logger.js';

it('validates callback input, binds state to the browser, and consumes state once', async () => {
  const { url, cookie } = await startGoogle();
  const query = {
    state: url.searchParams.get('state') ?? '',
    code: 'test-code',
  };
  expectGoogleFailure(
    await request(app)
      .get(callbackPath)
      .query({ ...query, callbackURL: '/elsewhere' }),
  );
  expectGoogleFailure(
    await request(app)
      .get(callbackPath)
      .query({ ...query, iss: 'https://other.example' })
      .set('Cookie', cookie),
  );
  await request(app)
    .head(callbackPath)
    .query(query)
    .set('Cookie', cookie)
    .expect(404);
  await request(app).post(callbackPath).send(query).expect(404);
  expectGoogleFailure(await request(app).get(callbackPath).query(query));
  expect(
    fetchProvider.mock.calls.some(
      ([input]) => getFetchUrl(input) === tokenEndpoint,
    ),
  ).toBe(false);

  sessionCookie(
    await request(app).get(callbackPath).query(query).set('Cookie', cookie),
  );
  expectGoogleFailure(
    await request(app).get(callbackPath).query(query).set('Cookie', cookie),
  );

  expect(url.searchParams.get('redirect_uri')).toBe(authOrigin + callbackPath);
  expect(url.searchParams.get('code_challenge_method')).toBe('S256');
  const tokenRequests = fetchProvider.mock.calls.filter(
    ([input]) => getFetchUrl(input) === tokenEndpoint,
  );
  expect(tokenRequests).toHaveLength(1);
  const body = tokenRequests[0][1]?.body;
  if (!(body instanceof URLSearchParams))
    throw new Error('Expected form-encoded token request.');
  const verifier = body.get('code_verifier') ?? '';
  expect(createHash('sha256').update(verifier).digest('base64url')).toBe(
    url.searchParams.get('code_challenge'),
  );
});

it('requires a same-origin JSON start request with only a Turnstile token', async () => {
  await request(app)
    .post(startPath)
    .send({ turnstileToken: 'challenge' })
    .expect(403);
  await request(app)
    .post(startPath)
    .set('Origin', authOrigin)
    .send({ turnstileToken: 'challenge', provider: 'other' })
    .expect(400);
  expect(fetchProvider).not.toHaveBeenCalled();
});

it('does not start Google sign-in when Turnstile rejects the challenge', async () => {
  fetchProvider.mockResolvedValueOnce(Response.json({ success: false }));

  const response = await request(app)
    .post(startPath)
    .set('Origin', authOrigin)
    .send({ turnstileToken: 'challenge' })
    .expect(403);

  expect(response.body).toEqual({
    error: 'turnstile_failed',
    message: 'The Turnstile challenge failed.',
  });
  expect(response.get('Set-Cookie')).toBeUndefined();
  expect(response.get('Location')).toBeUndefined();
  expect(fetchProvider).toHaveBeenCalledTimes(1);
});

it('goes back to the sign-up section when Google sign-in is cancelled', async () => {
  const { url, cookie } = await startGoogle();
  const response = await request(app)
    .get(callbackPath)
    .query({ state: url.searchParams.get('state'), error: 'access_denied' })
    .set('Cookie', cookie);
  expectGoogleFailure(response);
  expect(await db.user.findUnique({ where: { email } })).toBeNull();
});

it('creates no account when the OAuth state has expired', async () => {
  const { url, cookie } = await startGoogle();
  vi.setSystemTime(Date.now() + 11 * 60 * 1000);
  try {
    expectGoogleFailure(
      await request(app)
        .get(callbackPath)
        .query({ state: url.searchParams.get('state'), code: 'test-code' })
        .set('Cookie', cookie),
    );
  } finally {
    vi.useRealTimers();
  }
  expect(
    fetchProvider.mock.calls.map(([input]) => getFetchUrl(input)),
  ).not.toContain(tokenEndpoint);
  expect(await db.user.findUnique({ where: { email } })).toBeNull();
});

it('logs an unexpected callback error and goes back to the sign-up section', async () => {
  const error = new Error('Database is down.');
  const logError = vi.spyOn(logger, 'error');
  const transaction = vi
    .spyOn(googleSignInDatabase, '$transaction')
    .mockRejectedValueOnce(error);

  try {
    expectGoogleFailure(await completeGoogle());
    expect(logError).toHaveBeenCalledWith(
      { err: error },
      'Unexpected request error',
    );
  } finally {
    transaction.mockRestore();
    logError.mockRestore();
  }
});

it('rejects a cookieless callback before starting a database transaction', async () => {
  const { url } = await startGoogle();
  const query = {
    state: url.searchParams.get('state') ?? '',
    code: 'test-code',
  };
  const sharedTransaction = vi.spyOn(authDatabase, '$transaction');
  const googleTransaction = vi.spyOn(googleSignInDatabase, '$transaction');

  try {
    expectGoogleFailure(await request(app).get(callbackPath).query(query));
    expectGoogleFailure(
      await request(app)
        .get(callbackPath)
        .set('Cookie', '__Host-better-auth.state= ')
        .query(query),
    );
    expect(sharedTransaction).not.toHaveBeenCalled();
    expect(googleTransaction).not.toHaveBeenCalled();
  } finally {
    sharedTransaction.mockRestore();
    googleTransaction.mockRestore();
  }
});

it('lists teams while all five Google callback connections are busy', async () => {
  const signIns = await Promise.all(
    Array.from({ length: 5 }, () => startGoogle()),
  );
  const resumeGoogle = Promise.withResolvers<void>();
  const fetchGoogle = fetchProvider.getMockImplementation();
  if (!fetchGoogle) throw new Error('Expected a Google fetch mock.');

  let tokenRequests = 0;
  fetchProvider.mockImplementation(async (...args) => {
    if (getFetchUrl(args[0]) === tokenEndpoint) {
      tokenRequests++;
      await resumeGoogle.promise;
    }
    return fetchGoogle(...args);
  });
  const sharedTransaction = vi.spyOn(authDatabase, '$transaction');
  const callbacks = signIns.map(async ({ url, cookie }) =>
    request(app)
      .get(callbackPath)
      .set('Cookie', cookie)
      .query({ state: url.searchParams.get('state'), code: 'test-code' }),
  );
  const settledCallbacks = Promise.allSettled(callbacks);

  try {
    await vi.waitFor(() => expect(tokenRequests).toBe(5), { timeout: 3000 });
    await request(app)
      .get('/api/teams')
      .timeout({ deadline: 1500 })
      .expect(200);
    expect(sharedTransaction).not.toHaveBeenCalled();
  } finally {
    resumeGoogle.resolve();
    await settledCallbacks;
    sharedTransaction.mockRestore();
  }

  for (const response of await Promise.all(callbacks)) sessionCookie(response);
});
