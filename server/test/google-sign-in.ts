import { generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import request, { type Response as TestResponse } from 'supertest';
import { afterEach, beforeEach, expect, vi } from 'vitest';
import { app } from '../src/app.js';
import { authOrigin } from '../src/lib/auth.js';
import { db } from '../src/lib/db.js';

export const startPath = '/api/auth/sign-in/google';
export const callbackPath = '/api/auth/callback/google';
export const tokenEndpoint = 'https://oauth2.googleapis.com/token';
export const masterEmail = 'master@example.com';
const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
});
const jwk = {
  ...publicKey.export({ format: 'jwk' }),
  kid: 'test-key',
  alg: 'RS256',
};
export const fetchProvider = vi.fn<typeof fetch>();
export let claims: Record<string, unknown>;
export let email: string;
export let subject: string;
let idToken: string;
let emailLink: string;

beforeEach(() => {
  subject = randomUUID();
  email = `${subject}@gmail.com`;
  const now = Math.floor(Date.now() / 1000);
  claims = {
    iss: 'https://accounts.google.com',
    aud: process.env.GOOGLE_CLIENT_ID,
    iat: now,
    exp: now + 300,
    sub: subject,
    email: ` ${email.toUpperCase()} `,
    email_verified: true,
    name: 'Google Name',
  };
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('TURNSTILE_SECRET_KEY', 'turnstile-test-secret');
  vi.stubEnv('RESEND_API_KEY', 'resend-test-key');
  vi.stubEnv('EMAIL_FROM', 'notifications@example.com');
  vi.stubGlobal(
    'fetch',
    fetchProvider.mockReset().mockImplementation((input, options) => {
      const url = getFetchUrl(input);
      if (url === tokenEndpoint)
        return Promise.resolve(
          Response.json({
            access_token: 'test-access-token',
            id_token: idToken,
            token_type: 'Bearer',
          }),
        );
      if (url === 'https://www.googleapis.com/oauth2/v3/certs') {
        return Promise.resolve(Response.json({ keys: [jwk] }));
      }
      if (url === 'https://challenges.cloudflare.com/turnstile/v0/siteverify') {
        return Promise.resolve(
          Response.json({
            success: true,
            hostname: new URL(authOrigin).hostname,
          }),
        );
      }
      if (url === 'https://api.resend.com/emails') {
        if (typeof options?.body !== 'string')
          throw new Error('Expected email JSON.');
        const { text } = JSON.parse(options.body) as { text: string };
        emailLink = text.match(/https:\/\/[^\s]+/)?.[0] ?? '';
        return Promise.resolve(new Response());
      }
      throw new Error(`Unexpected external request: ${url}`);
    }),
  );
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await db.settings.deleteMany({ where: { id: 1 } });
  await db.user.deleteMany({
    where: { OR: [{ email: { startsWith: subject } }, { email: masterEmail }] },
  });
  await db.verification.deleteMany({
    where: { identifier: { startsWith: 'auth-state:' } },
  });
});

export async function startGoogle() {
  const response = await request(app)
    .post(startPath)
    .set('Origin', authOrigin)
    .send({ turnstileToken: 'challenge' })
    .expect(200)
    .expect('Cache-Control', 'no-store');
  const { url: authorizationUrl } = response.body as { url: string };
  const url = new URL(authorizationUrl);
  expect(url.origin).toBe('https://accounts.google.com');
  const cookie = response.get('Set-Cookie')?.[0] ?? '';
  expect(cookie).toMatch(/^__Host-better-auth\.state=/);
  expect(cookie).toContain('; Path=/; HttpOnly; Secure; SameSite=Lax');
  expect(cookie).not.toMatch(/;\s*Domain=/i);
  idToken = signClaims();
  return { url, cookie: cookie.split(';')[0] };
}

function signClaims() {
  const header = Buffer.from(
    JSON.stringify({ alg: 'RS256', kid: jwk.kid }),
  ).toString('base64url');
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const token = `${header}.${payload}`;
  return `${token}.${sign('sha256', Buffer.from(token), privateKey).toString('base64url')}`;
}

export async function completeGoogle(extraQuery?: { hd: string }) {
  const { url, cookie } = await startGoogle();
  return request(app)
    .get(callbackPath)
    .set('Cookie', cookie)
    .query({
      state: url.searchParams.get('state'),
      code: 'test-code',
      ...extraQuery,
    });
}

export function expectGoogleFailure(
  response: TestResponse,
  code = 'google_sign_in_failed',
) {
  expect(response.status, JSON.stringify(response.body)).toBe(303);
  expect(response.get('Location')).toBe(`/?signInError=${code}#register`);
  expect(response.get('Set-Cookie')).toBeUndefined();
  expect(response.get('Cache-Control')).toBe('no-store');
}

export async function requestEmailLink(email: string) {
  await request(app)
    .post('/api/auth/sign-in/magic-link')
    .send({ email, turnstileToken: 'challenge', locale: 'en' })
    .expect(200);
  const link = new URL(emailLink);
  expect(link.origin + link.pathname).toBe(`${authOrigin}/sign-in/confirm`);
  return link.searchParams.get('token') ?? '';
}

export function confirmEmailLink(token: string) {
  return request(app)
    .post('/api/auth/magic-link/verify')
    .set('Origin', authOrigin)
    .send({ token });
}

export async function signInByEmail(email: string) {
  const token = await requestEmailLink(email);
  return sessionCookie(await confirmEmailLink(token), 204);
}

export function sessionCookie(response: TestResponse, status = 303) {
  expect(response.status, JSON.stringify(response.body)).toBe(status);
  expect(response.get('Location')).toBe(status === 303 ? '/' : undefined);
  const cookie =
    response
      .get('Set-Cookie')
      ?.find((value) =>
        value.startsWith('__Host-better-auth.session_token='),
      ) ?? '';
  expect(cookie).toContain('; Path=/; HttpOnly; Secure; SameSite=Lax');
  expect(cookie).not.toMatch(/;\s*Domain=/i);
  expect(cookie).toContain('Max-Age=2592000');
  return cookie.split(';')[0];
}

export async function expectUser(cookie: string, user: object) {
  const response = await request(app)
    .get('/api/me')
    .set('Cookie', cookie)
    .expect(200);
  expect(response.body).toMatchObject({ user });
}

export function getFetchUrl(input: Parameters<typeof fetch>[0]) {
  if (typeof input === 'string') return input;
  return input instanceof URL ? input.href : input.url;
}
