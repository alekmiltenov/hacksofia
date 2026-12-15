import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { app, createApp } from './app.js';

describe('API middleware', () => {
  it('returns a JSON 404 for an unknown API route', async () => {
    const response = await request(app).get('/api/unknown');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: 'not_found',
      message: 'This API route does not exist.',
    });
  });

  it('returns a validation error for malformed JSON', async () => {
    const response = await request(app)
      .post('/api/health')
      .type('json')
      .send('{"name":');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: 'validation_failed',
      message: 'The JSON body is malformed.',
    });
  });

  it.each([
    ['get', '/api/me', 'Content-Type', 'application/json; charset=iso-8859-1'],
    [
      'post',
      '/api/auth/sign-out',
      'Content-Type',
      'application/json; charset=iso-8859-1',
    ],
    ['get', '/api/me', 'Content-Encoding', 'unsupported'],
    ['post', '/api/auth/sign-out', 'Content-Encoding', 'unsupported'],
  ] as const)(
    'returns a validation error for %s %s with unsupported %s',
    async (method, path, header, value) => {
      const response = await request(app)
        [method](path)
        .type('json')
        .set(header, value)
        .send('{}')
        .expect(400);

      expect(response.body).toEqual({
        error: 'validation_failed',
        message:
          'The JSON body uses an unsupported charset or content encoding.',
      });
      expect(response.get('Set-Cookie')).toBeUndefined();
    },
  );

  it('rejects JSON larger than 100 KB', async () => {
    const response = await request(app)
      .post('/api/health')
      .send({ name: 'a'.repeat(100 * 1024) });

    expect(response.status).toBe(413);
    expect(response.body).toEqual({
      error: 'payload_too_large',
      message: 'The JSON body exceeds 100 KB.',
    });
  });

  it('sets security headers', async () => {
    const response = await request(app).get('/api/health');

    expect(response.get('X-Content-Type-Options')).toBe('nosniff');
  });
});

describe('built frontend', () => {
  let dist: string;
  let site: ReturnType<typeof createApp>;

  beforeAll(async () => {
    dist = await mkdtemp(join(tmpdir(), 'hacksofia-client-'));
    await mkdir(join(dist, 'assets'));
    await writeFile(join(dist, 'index.html'), '<!doctype html>the app');
    await writeFile(join(dist, 'assets', 'index-abc123.js'), 'export {};');
    await writeFile(join(dist, 'favicon.svg'), '<svg></svg>');
    await writeFile(join(dist, 'email-logo.png'), 'logo');
    site = createApp(dist);
  });

  afterAll(async () => {
    await rm(dist, { recursive: true });
  });

  it('serves hashed assets with a long cache lifetime', async () => {
    const response = await request(site)
      .get('/assets/index-abc123.js')
      .expect(200);

    expect(response.text).toBe('export {};');
    expect(response.get('Cache-Control')).toBe(
      'public, max-age=31536000, immutable',
    );
  });

  it('serves other files without the long cache lifetime', async () => {
    const response = await request(site).get('/favicon.svg').expect(200);

    expect(response.get('Cache-Control')).toBe('public, max-age=0');
  });

  it.each([
    ['/email-logo.png', 'cross-origin'],
    ['/favicon.svg', 'same-origin'],
  ])(
    'lets other origins load only the email logo (%s)',
    async (path, policy) => {
      const response = await request(site).get(path).expect(200);

      expect(response.get('Cross-Origin-Resource-Policy')).toBe(policy);
    },
  );

  it.each(['/', '/index.html', '/teams/abc'])(
    'serves an uncached index.html for %s',
    async (path) => {
      const response = await request(site)
        .get(path)
        .set('Accept', 'text/html')
        .expect(200);

      expect(response.text).toBe('<!doctype html>the app');
      expect(response.get('Cache-Control')).toBe('no-cache');
    },
  );

  it.each([
    ['get', '/assets/missing.js', 'text/html'],
    ['get', '/teams/abc', 'application/json'],
    ['post', '/teams/abc', 'text/html'],
  ] as const)(
    'does not answer %s %s (Accept: %s) with index.html',
    async (method, path, accept) => {
      const response = await request(site)
        [method](path)
        .set('Accept', accept)
        .expect(404);

      expect(response.text).not.toContain('the app');
    },
  );

  it('keeps a missing asset out of every cache', async () => {
    const response = await request(site).get('/assets/missing.js').expect(404);

    expect(response.get('Cache-Control')).toBe('no-store');
  });

  it('answers HEAD for a frontend route', async () => {
    const response = await request(site)
      .head('/teams/abc')
      .set('Accept', 'text/html')
      .expect(200);

    expect(response.get('Content-Type')).toContain('text/html');
    expect(response.get('Cache-Control')).toBe('no-cache');
  });

  it('does not redirect a directory to a trailing slash', async () => {
    await request(site).get('/assets').set('Accept', 'text/html').expect(200);
  });

  it('rate-limits the index.html fallback per IP, not static files', async () => {
    const limited = createApp(dist);
    const initial = await request(limited).get('/teams/abc').expect(200);
    const remaining = Number(
      initial.get('RateLimit')?.match(/remaining=(\d+)/)?.[1],
    );
    expect(remaining).toBeGreaterThan(0);
    for (let count = 0; count < remaining; count++) {
      await request(limited).get('/teams/abc').expect(200);
    }

    const response = await request(limited)
      .get('/teams/abc')
      .expect(429)
      .expect('Retry-After', /^\d+$/);

    expect(response.body).toMatchObject({ error: 'too_many_requests' });
    await request(limited).get('/assets/index-abc123.js').expect(200);
  }, 30_000);

  it('keeps the JSON 404 for unknown API routes', async () => {
    const response = await request(site)
      .get('/api/unknown')
      .set('Accept', 'text/html')
      .expect(404);

    expect(response.body).toMatchObject({ error: 'not_found' });
  });

  it('allows only HTTPS images, Google Fonts and Turnstile from elsewhere', async () => {
    const response = await request(site).get('/').expect(200);
    const policy = response.get('Content-Security-Policy');

    expect(policy).toContain("img-src 'self' data: https:;");
    expect(policy).toContain("style-src 'self' https://fonts.googleapis.com;");
    expect(policy).toContain("font-src 'self' https://fonts.gstatic.com");
    expect(policy).toContain(
      "script-src 'self' https://challenges.cloudflare.com;",
    );
    expect(policy).toContain(
      "frame-src 'self' https://challenges.cloudflare.com",
    );
  });

  it('sends X-Robots-Tag: noindex only when NOINDEX is set', async () => {
    vi.stubEnv('NOINDEX', 'true');
    const staging = createApp(dist);
    vi.unstubAllEnvs();
    const production = createApp(dist);

    for (const path of ['/', '/mentors', '/missing.js']) {
      const stagingResponse = await request(staging).get(path);
      const productionResponse = await request(production).get(path);

      expect(stagingResponse.get('X-Robots-Tag')).toBe('noindex');
      expect(productionResponse.get('X-Robots-Tag')).toBeUndefined();
    }
  });

  it('sends X-Robots-Tag: noindex on pages with participants, also in production', async () => {
    const production = createApp(dist);
    const noindexPaths = [
      '/api/health',
      '/api/people',
      '/hackers/abc',
      '/teams',
      '/teams/abc',
      '/Teams/abc',
      '/account',
      '/admin/participants',
    ];

    for (const path of noindexPaths) {
      const response = await request(production).get(path);

      expect(response.get('X-Robots-Tag'), path).toBe('noindex');
    }
    for (const path of ['/', '/mentors', '/leaderboard', '/teamsx']) {
      const response = await request(production).get(path);

      expect(response.get('X-Robots-Tag'), path).toBeUndefined();
    }
  });

  it('starts without a built frontend and serves only the API', async () => {
    const apiOnly = createApp(join(dist, 'missing'));

    await request(apiOnly).get('/api/health').expect(200);
    await request(apiOnly).get('/').set('Accept', 'text/html').expect(404);
  });
});
