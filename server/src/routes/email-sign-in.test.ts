import { createHash, randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { app } from '../app.js';
import { authOrigin } from '../lib/auth.js';
import { db } from '../lib/db.js';

const requestPath = '/api/auth/sign-in/magic-link';
const siteverify = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const resend = 'https://api.resend.com/emails';
const expectedHostname = new URL(authOrigin).hostname;
const domain = `${randomUUID()}.example.com`;
const fetchProvider = vi.fn<typeof fetch>();
let email: string;

beforeEach(() => {
  email = `${randomUUID()}@${domain}`;
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('TURNSTILE_SECRET_KEY', 'turnstile-test-secret');
  vi.stubEnv('RESEND_API_KEY', 'resend-test-key');
  vi.stubEnv('EMAIL_FROM', 'notifications@example.com');
  vi.stubGlobal(
    'fetch',
    fetchProvider.mockReset().mockImplementation((url) => {
      if (url === siteverify)
        return Promise.resolve(
          Response.json({ success: true, hostname: expectedHostname }),
        );
      if (url === resend) return Promise.resolve(new Response());
      throw new Error('Unexpected external request.');
    }),
  );
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await db.settings.deleteMany({ where: { id: 1 } });
  await db.verification.deleteMany({ where: { value: { contains: domain } } });
  await db.user.deleteMany({ where: { email: { endsWith: domain } } });
});

it('sends a localized confirm-page link and stores only its hash', async () => {
  const { url, subject, to } = await requestLink(` ${email.toUpperCase()} `);
  expect(to).toEqual([email]);
  expect(subject).toBe('Sign in to HackSofia');
  expect(url.origin).toBe(authOrigin);
  expect(url.pathname).toBe('/sign-in/confirm');
  expect([...url.searchParams.keys()]).toEqual(['token']);
  const [, verification] = fetchProvider.mock.calls[0];
  expect(verification?.method).toBe('POST');
  expect(verification?.body).toEqual(
    new URLSearchParams({
      secret: 'turnstile-test-secret',
      response: 'challenge',
    }),
  );

  const token = url.searchParams.get('token') ?? '';
  const hash = createHash('sha256').update(token).digest('base64url');
  const pending = await db.verification.findFirstOrThrow({
    where: { value: { contains: email } },
  });
  expect(pending.identifier).toBe(`magic-link:${hash}`);
  expect(pending.value).not.toContain(token);
  expect(pending.expiresAt.getTime() - pending.createdAt.getTime()).toBeCloseTo(
    900_000,
    -3,
  );
  expect(await db.user.findUnique({ where: { email } })).toBeNull();
});

it.each([
  ['en', 'Sign in to HackSofia'],
  ['bg', 'Вход в HackSofia'],
] as const)(
  'sends the email in the language of the page that asked (%s)',
  async (locale, expected) => {
    await db.user.create({
      data: { id: randomUUID(), email, name: '', emailVerified: true, locale },
    });
    const other = locale === 'en' ? 'bg' : 'en';
    expect((await requestLink(email, other)).subject).not.toBe(expected);
    expect((await requestLink(email, locale)).subject).toBe(expected);
  },
);

it.each([
  [{}, 'turnstileToken'],
  [{ turnstileToken: 'challenge' }, 'locale'],
  [{ locale: 'fr', turnstileToken: 'challenge' }, 'locale'],
  [{ turnstileToken: ' ' }, 'turnstileToken'],
  [{ turnstileToken: 't'.repeat(2049) }, 'turnstileToken'],
  [{ email: 'invalid', turnstileToken: 'challenge' }, 'email'],
  [
    { callbackURL: 'https://other.example', turnstileToken: 'challenge' },
    'callbackURL',
  ],
])('rejects invalid sign-in input for %s (%s)', async (body, field) => {
  const response = await request(app)
    .post(requestPath)
    .send({ email, ...body })
    .expect(400);
  expect(response.body).toMatchObject({
    error: 'validation_failed',
    fields: { [field]: expect.any(String) as unknown },
  });
  expect(fetchProvider).not.toHaveBeenCalled();
});

it('rejects query parameters and non-JSON sign-in requests', async () => {
  await request(app)
    .post(requestPath)
    .query({ name: 'Unexpected' })
    .send({ email, turnstileToken: 'challenge', locale: 'en' })
    .expect(400);
  await request(app)
    .post(requestPath)
    .type('form')
    .send({ email, turnstileToken: 'challenge', locale: 'en' })
    .expect(400);
  expect(fetchProvider).not.toHaveBeenCalled();
});

it.each([
  [200, { success: false }, 403, 'turnstile_failed'],
  [200, { success: true }, 403, 'turnstile_failed'],
  [200, { success: true, hostname: 'evil.example' }, 403, 'turnstile_failed'],
  [
    200,
    { success: true, hostname: 'evil.example', metadata: {} },
    403,
    'turnstile_failed',
  ],
  [
    200,
    { success: false, 'error-codes': ['invalid-input-secret'] },
    503,
    'turnstile_unavailable',
  ],
  [200, { success: 'true' }, 503, 'turnstile_unavailable'],
  [
    500,
    { success: true, hostname: expectedHostname },
    503,
    'turnstile_unavailable',
  ],
])(
  'fails closed on Siteverify HTTP %s and body %j',
  async (status, body, expected, code) => {
    fetchProvider.mockResolvedValueOnce(Response.json(body, { status }));
    const response = await request(app)
      .post(requestPath)
      .send({ email, turnstileToken: 'challenge', locale: 'en' })
      .expect(expected);
    expect(response.body).toMatchObject({ error: code });
    expect(fetchProvider).toHaveBeenCalledTimes(1);
    expect(
      await db.verification.count({ where: { value: { contains: email } } }),
    ).toBe(0);
  },
);

it.each([{}, { interactive: true, ephemeral_id: 'x:visitor' }])(
  'accepts the metadata that real keys send: %j',
  async (metadata) => {
    fetchProvider.mockResolvedValueOnce(
      Response.json({ success: true, hostname: expectedHostname, metadata }),
    );
    await requestLink();
  },
);

it('matches the Turnstile hostname case-insensitively', async () => {
  fetchProvider.mockResolvedValueOnce(
    Response.json({
      success: true,
      hostname: expectedHostname.toUpperCase(),
    }),
  );
  await requestLink();
});

it.each([
  ['development', 200],
  ['production', 403],
])(
  "accepts Cloudflare's test-key answer for example.com only outside production (%s)",
  async (environment, expected) => {
    vi.stubEnv('NODE_ENV', environment);
    fetchProvider.mockResolvedValueOnce(
      Response.json({
        success: true,
        hostname: 'example.com',
        metadata: { result_with_testing_key: true },
      }),
    );
    await request(app)
      .post(requestPath)
      .send({ email, turnstileToken: 'challenge', locale: 'en' })
      .expect(expected);
  },
);

it('returns a generic email delivery error when Resend rejects delivery', async () => {
  fetchProvider.mockResolvedValueOnce(
    Response.json({ success: true, hostname: expectedHostname }),
  );
  fetchProvider.mockResolvedValueOnce(
    new Response('private provider details', { status: 422 }),
  );
  await request(app)
    .post(requestPath)
    .send({ email, turnstileToken: 'challenge', locale: 'en' })
    .expect(503, {
      error: 'email_delivery_failed',
      message: 'Could not send the sign-in email.',
    });
});

it('does not count failed Turnstile challenges against the email limit', async () => {
  for (let attempt = 0; attempt < 5; attempt++) {
    fetchProvider.mockResolvedValueOnce(Response.json({ success: false }));
    await request(app)
      .post(requestPath)
      .send({ email, turnstileToken: 'challenge', locale: 'en' })
      .expect(403);
  }

  await requestLink(email);
});

it.each(['missing secret', 'network failure'])(
  'returns a generic Turnstile service error on %s',
  async (failure) => {
    if (failure === 'missing secret') {
      vi.stubEnv('TURNSTILE_SECRET_KEY', undefined);
    } else {
      fetchProvider.mockRejectedValueOnce(new Error('Private provider error'));
    }

    await request(app)
      .post(requestPath)
      .send({ email, turnstileToken: 'challenge', locale: 'en' })
      .expect(503, {
        error: 'turnstile_unavailable',
        message: 'Could not verify the Turnstile challenge.',
      });
    expect(fetchProvider).toHaveBeenCalledTimes(
      failure === 'missing secret' ? 0 : 1,
    );
  },
);

it('throttles the sixth verified request across spellings of the same email', async () => {
  for (let attempt = 0; attempt < 5; attempt++) {
    await request(app)
      .post(requestPath)
      .send({ email, turnstileToken: 'challenge', locale: 'en' })
      .expect(200);
  }
  const limited = await request(app)
    .post(requestPath)
    .send({
      email: ` ${email.toUpperCase()} `,
      turnstileToken: 'challenge',
      locale: 'en',
    })
    .expect('Retry-After', /^\d+$/)
    .expect(429);
  expect(limited.body).toMatchObject({ error: 'too_many_requests' });
  expect(fetchProvider).toHaveBeenCalledTimes(11);
  await request(app)
    .post(requestPath)
    .send({
      email: `other@${domain}`,
      turnstileToken: 'challenge',
      locale: 'en',
    })
    .expect(200);
});

it('shares the email rate-limit bucket across Gmail dot and +tag variants without altering stored email', async () => {
  try {
    expect((await requestLink('alice@gmail.com')).to).toEqual([
      'alice@gmail.com',
    ]);
    expect((await requestLink('alice@gmail.com')).to).toEqual([
      'alice@gmail.com',
    ]);
    expect((await requestLink('a.lice@gmail.com')).to).toEqual([
      'a.lice@gmail.com',
    ]);
    expect((await requestLink('a.lice@gmail.com')).to).toEqual([
      'a.lice@gmail.com',
    ]);
    expect((await requestLink('alice+tag@googlemail.com')).to).toEqual([
      'alice+tag@googlemail.com',
    ]);

    const limited = await request(app)
      .post(requestPath)
      .send({
        email: 'a.lice+other@googlemail.com',
        turnstileToken: 'challenge',
        locale: 'en',
      })
      .expect('Retry-After', /^\d+$/)
      .expect(429);
    expect(limited.body).toMatchObject({ error: 'too_many_requests' });
  } finally {
    await db.verification.deleteMany({
      where: {
        OR: [
          { value: { contains: '@gmail.com' } },
          { value: { contains: '@googlemail.com' } },
        ],
      },
    });
  }
});

async function requestLink(address = email, locale = 'en') {
  await request(app)
    .post(requestPath)
    .send({ email: address, turnstileToken: 'challenge', locale })
    .expect(200, { success: true });
  const [, options] =
    fetchProvider.mock.calls.filter(([url]) => url === resend).at(-1) ?? [];
  if (typeof options?.body !== 'string')
    throw new Error('Missing Resend payload.');
  const { to, text, subject } = JSON.parse(options.body) as {
    to: string[];
    text: string;
    subject: string;
  };
  return { to, subject, url: new URL(text.split('\n')[2]) };
}
