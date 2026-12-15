import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import request from 'supertest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { app } from '../../app.js';
import type { User } from '../../generated/prisma/client.js';
import { auth } from '../../lib/auth.js';
import { db } from '../../lib/db.js';
import { TERMS_VERSION } from '../../schemas/profile.js';
import { hasError } from '../../../test/has-error.js';

const testAuth = betterAuth({ ...auth.options, plugins: [testUtils()] });
const userId = randomUUID();
const path = '/api/admin/settings';
const origin = 'https://hacksofia.example';
const emptySettings = {
  registrationDeadline: null,
  startsAt: null,
  endsAt: null,
  locationBg: null,
  locationEn: null,
  discordUrl: null,
  mentorSelectionOpensAt: null,
  submissionDeadline: null,
  themeBg: null,
  themeEn: null,
  themeRevealed: false,
  bannerBg: null,
  bannerEn: null,
  leaderboardPublished: false,
  prizeEuros: 1000,
};

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockRejectedValue(new Error('Unexpected provider request')),
  );
});

afterEach(async () => {
  vi.unstubAllGlobals();
  await db.$transaction([
    db.user.deleteMany({ where: { id: userId } }),
    db.settings.deleteMany({ where: { id: 1 } }),
    db.adminLog.deleteMany({ where: { targetType: 'settings' } }),
  ]);
});

it('rejects a missing or invalid session before checking the origin', async () => {
  await request(app)
    .patch(path)
    .send({ themeRevealed: true })
    .expect('Cache-Control', 'no-store')
    .expect(401)
    .expect(hasError('not_logged_in'));

  const { cookie } = await signIn();
  await request(app)
    .patch(path)
    .set('Cookie', `${cookie}invalid`)
    .set('Origin', origin)
    .send({ themeRevealed: true })
    .expect(401)
    .expect(hasError('not_logged_in'));
  await expectUntouched();
});

it.each([
  { email: `participant-${userId}@example.com`, emailVerified: true },
  { email: 'master@example.com', emailVerified: false },
])('rejects participant $email with verified=$emailVerified', async (user) => {
  const { cookie } = await signIn({ ...user, role: 'participant' });
  await patchSettings(cookie, { themeRevealed: true })
    .expect(403)
    .expect(hasError('forbidden'));
  await expectUntouched();
});

it.each([
  undefined,
  'https://evil.example',
  `${origin}/`,
  'http://hacksofia.example',
])('rejects an admin write with origin %s', async (badOrigin) => {
  const { cookie } = await signIn();
  const patch = request(app).patch(path).set('Cookie', cookie);
  await (badOrigin ? patch.set('Origin', badOrigin) : patch)
    .send({ themeRevealed: true })
    .expect('Cache-Control', 'no-store')
    .expect(403)
    .expect(hasError('forbidden'));
  await expectUntouched();
});

it('lets the master admin write and records their account as the actor', async () => {
  const { cookie } = await signIn({
    email: 'master@example.com',
    emailVerified: true,
    role: 'participant',
  });
  await patchSettings(cookie, { bannerBg: 'Здравей' }).expect(200);
  expect(await db.adminLog.findMany()).toMatchObject([
    { adminId: userId, targetType: 'settings' },
  ]);
});

it.each([
  ['an empty object', {}],
  ['an array', [{ themeRevealed: true }]],
  ['an unknown field', { themeRevealed: true, theme: 'x' }],
  ['the id', { id: 2 }],
  ['a string boolean', { themeRevealed: 'true' }],
  ['a null boolean', { leaderboardPublished: null }],
  ['a prize of zero', { prizeEuros: 0 }],
  ['a negative prize', { prizeEuros: -5 }],
  ['a prize with cents', { prizeEuros: 1000.5 }],
  ['a prize written as text', { prizeEuros: '1000' }],
  ['a prize too big for the database', { prizeEuros: 1_000_000_001 }],
  ['a number text', { locationBg: 5 }],
  ['a date without a timezone', { startsAt: '2027-02-01T09:00:00' }],
  ['a date without a time', { startsAt: '2027-02-01' }],
  ['an impossible date', { endsAt: '2027-02-30T09:00:00Z' }],
  ['a year before 1970', { endsAt: '0000-01-01T00:00:00Z' }],
  ['a year after 9999', { endsAt: '9999-12-31T23:59:59-01:00' }],
  ['a non-HTTPS Discord link', { discordUrl: 'http://discord.example/x' }],
  ['a malformed Discord link', { discordUrl: 'https://' }],
  ['a Discord link with a NUL', { discordUrl: 'https://d.example/x\u0000' }],
  [
    'a Discord link with a lone surrogate',
    { discordUrl: 'https://d.example/\ud800' },
  ],
  ['a Discord link with a newline', { discordUrl: 'https://d.example/a\nb' }],
  ['a Discord link with a space', { discordUrl: 'https://d.example/a b' }],
  ['a whitespace-only location', { locationBg: '   ' }],
  ['an empty theme', { themeEn: '' }],
  ['a text with a NUL character', { themeBg: 'a\u0000b' }],
  ['a text with a lone surrogate', { bannerEn: 'a\ud800b' }],
])('rejects %s without changing anything', async (_name, body) => {
  const { cookie } = await signIn();
  await patchSettings(cookie, body)
    .expect('Cache-Control', 'no-store')
    .expect(400)
    .expect(hasError('validation_failed'));
  await expectUntouched();

  await db.settings.create({ data: { themeBg: 'Тайна' } });
  await patchSettings(cookie, body).expect(400);
  expect(
    await db.settings.findUniqueOrThrow({ where: { id: 1 } }),
  ).toMatchObject({ themeBg: 'Тайна' });
  expect(await db.adminLog.count()).toBe(0);
});

it.each([
  ['locationBg', 200],
  ['locationEn', 200],
  ['themeBg', 100],
  ['themeEn', 100],
  ['bannerBg', 300],
  ['bannerEn', 300],
])('limits %s to %i characters', async (field, limit) => {
  const { cookie } = await signIn();
  await patchSettings(cookie, { [field]: 'Ж'.repeat(limit + 1) })
    .expect(400)
    .expect(hasError('validation_failed'))
    .expect(({ body }: { body: { fields: unknown } }) => {
      expect(body.fields).toEqual({ [field]: 'too_long' });
    });
  await expectUntouched();
  await patchSettings(cookie, { [field]: 'Ж'.repeat(limit) }).expect(200);
});

it('names invalid fields and rejects query parameters and malformed bodies', async () => {
  const { cookie } = await signIn();
  await patchSettings(cookie, { themeRevealed: 'yes', theme: 'x' })
    .expect(400)
    .expect(({ body }) => {
      expect(body).toMatchObject({
        fields: { themeRevealed: 'invalid', theme: 'unknown_field' },
      });
    });
  await patchSettings(cookie, { themeRevealed: true }, '?theme=true').expect(
    400,
  );
  await patchRaw(cookie, 'application/json', '{').expect(400);
  await patchRaw(cookie, 'text/plain', 'themeRevealed').expect(400);
  await expectUntouched();
});

it('creates the missing singleton from defaults and logs a null before', async () => {
  const { cookie } = await signIn();
  const settings = {
    ...emptySettings,
    bannerEn: 'Welcome',
    themeRevealed: true,
  };
  await patchSettings(cookie, { bannerEn: 'Welcome', themeRevealed: true })
    .expect('Cache-Control', 'no-store')
    .expect(200, { settings });

  expect(await db.settings.count()).toBe(1);
  expect(await db.adminLog.findMany()).toMatchObject([
    {
      adminId: userId,
      action: 'settings.update',
      targetType: 'settings',
      targetId: '1',
      before: null,
      after: settings,
    },
  ]);
  await request(app).get(path).set('Cookie', cookie).expect(200, { settings });
});

it('keeps omitted values, clears nulls and logs exact snapshots', async () => {
  const { cookie } = await signIn();
  const stored = {
    registrationDeadline: '2027-01-10T00:00:00.000Z',
    startsAt: '2027-02-01T09:00:00.000Z',
    endsAt: '2027-02-03T17:00:00.000Z',
    mentorSelectionOpensAt: '2027-02-01T10:00:00.000Z',
    submissionDeadline: '2027-02-03T09:00:00.000Z',
    locationBg: 'Място',
    locationEn: 'Venue',
    discordUrl: 'https://discord.example/invite',
    themeBg: 'Тайна',
    themeEn: 'Secret',
    themeRevealed: false,
    bannerBg: 'Банер',
    bannerEn: 'Banner',
    leaderboardPublished: true,
    prizeEuros: 2500,
  };
  await db.settings.create({ data: stored });

  const patch = {
    startsAt: '2027-02-01T12:00:00+03:00',
    endsAt: null,
    discordUrl: null,
    bannerBg: '',
    themeRevealed: true,
  };
  const updated = {
    ...stored,
    startsAt: '2027-02-01T09:00:00.000Z',
    endsAt: null,
    discordUrl: null,
    bannerBg: '',
    themeRevealed: true,
  };
  await patchSettings(cookie, patch).expect(200, { settings: updated });
  await request(app)
    .get(path)
    .set('Cookie', cookie)
    .expect(200, { settings: updated });

  await patchSettings(cookie, { locationEn: null }).expect(200);
  const logs = await db.adminLog.findMany({ orderBy: { createdAt: 'asc' } });
  expect(logs).toMatchObject([
    { before: stored, after: updated },
    { before: updated, after: { ...updated, locationEn: null } },
  ]);
});

it('starts the prize at 1000 on the first save, then changes it and clears it', async () => {
  const { cookie } = await signIn();
  const revealed = { ...emptySettings, themeRevealed: true };
  await patchSettings(cookie, { themeRevealed: true }).expect(200, {
    settings: revealed,
  });
  await patchSettings(cookie, { prizeEuros: 2500 }).expect(200, {
    settings: { ...revealed, prizeEuros: 2500 },
  });
  await patchSettings(cookie, { prizeEuros: null }).expect(200, {
    settings: { ...revealed, prizeEuros: null },
  });
  expect(
    await db.adminLog.findMany({ orderBy: { createdAt: 'asc' } }),
  ).toMatchObject([
    { after: { prizeEuros: 1000 } },
    { before: { prizeEuros: 1000 }, after: { prizeEuros: 2500 } },
    { before: { prizeEuros: 2500 }, after: { prizeEuros: null } },
  ]);
});

it('trims text fields and turns a whitespace-only banner into null publicly', async () => {
  const { cookie } = await signIn();
  const settings = {
    ...emptySettings,
    locationBg: 'София',
    bannerBg: '',
    bannerEn: 'Welcome',
  };
  await patchSettings(cookie, {
    locationBg: '  София  ',
    bannerBg: '   ',
    bannerEn: '  Welcome  ',
  }).expect(200, { settings });
  await request(app)
    .get('/api/settings')
    .expect(200, {
      settings: {
        ...settings,
        bannerBg: null,
        isGoogleSignInEnabled: true,
        termsVersion: TERMS_VERSION,
      },
    });
});

it('keeps log entries after the actor account is deleted', async () => {
  const { cookie } = await signIn();
  await patchSettings(cookie, { themeRevealed: true }).expect(200);
  await db.user.delete({ where: { id: userId } });
  expect(await db.adminLog.findMany()).toMatchObject([{ adminId: userId }]);
});

it('rolls back the settings and the log when the log write fails', async () => {
  const { cookie } = await signIn();
  await db.settings.create({ data: { themeBg: 'Тайна' } });
  await db.$executeRaw`
    CREATE FUNCTION fail_admin_log() RETURNS trigger LANGUAGE plpgsql AS
    $$ BEGIN RAISE EXCEPTION 'admin log failure'; END $$`;
  await db.$executeRaw`
    CREATE TRIGGER fail_admin_log BEFORE INSERT ON "AdminLog"
    FOR EACH ROW EXECUTE FUNCTION fail_admin_log()`;
  try {
    await patchSettings(cookie, { themeBg: 'Нова' })
      .expect(500)
      .expect(hasError('internal_error'));
  } finally {
    await db.$executeRaw`DROP TRIGGER fail_admin_log ON "AdminLog"`;
    await db.$executeRaw`DROP FUNCTION fail_admin_log()`;
  }
  expect(
    await db.settings.findUniqueOrThrow({ where: { id: 1 } }),
  ).toMatchObject({ themeBg: 'Тайна' });
  expect(await db.adminLog.count()).toBe(0);
});

it('serializes concurrent first writes into one singleton and a linked log chain', async () => {
  const { cookie } = await signIn();
  const patches = [
    { locationBg: 'Място' },
    { locationEn: 'Venue' },
    { themeBg: 'Тайна' },
    { themeEn: 'Secret' },
    { bannerBg: 'Банер' },
    { bannerEn: 'Banner' },
    { themeRevealed: true },
    { leaderboardPublished: true },
  ];
  await Promise.all(
    patches.map((patch) => patchSettings(cookie, patch).expect(200)),
  );

  const final = {
    ...emptySettings,
    ...Object.assign({}, ...patches),
  } as typeof emptySettings;
  expect(await db.settings.count()).toBe(1);
  await request(app)
    .get(path)
    .set('Cookie', cookie)
    .expect(200, { settings: final });

  const logs = await db.adminLog.findMany({ orderBy: { createdAt: 'asc' } });
  expect(logs).toHaveLength(patches.length);
  expect(logs[0].before).toBeNull();
  logs.slice(1).forEach((log, index) => {
    expect(log.before).toEqual(logs[index].after);
  });
  expect(logs.at(-1)?.after).toEqual(final);
});

it.each([
  [
    'both dates together',
    {},
    { startsAt: '2027-02-03T09:00:00Z', endsAt: '2027-02-01T09:00:00Z' },
  ],
  [
    'only the end, before the stored start',
    { startsAt: new Date('2027-02-03T09:00:00Z') },
    { endsAt: '2027-02-01T09:00:00Z' },
  ],
  [
    'only the start, after the stored end',
    { endsAt: new Date('2027-02-01T09:00:00Z') },
    { startsAt: '2027-02-03T09:00:00Z' },
  ],
])('rejects an end before the start: %s', async (_name, stored, body) => {
  const { cookie } = await signIn();
  const before = await db.settings.create({ data: stored });
  await patchSettings(cookie, body)
    .expect(400)
    .expect(hasError('validation_failed'))
    .expect(({ body: error }: { body: { fields: unknown } }) => {
      expect(error.fields).toEqual({ endsAt: 'before_start' });
    });
  expect(await db.settings.findUniqueOrThrow({ where: { id: 1 } })).toEqual(
    before,
  );
  expect(await db.adminLog.count()).toBe(0);
});

it('rejects an end before the start when no settings exist yet', async () => {
  const { cookie } = await signIn();
  await patchSettings(cookie, {
    startsAt: '2027-02-03T09:00:00Z',
    endsAt: '2027-02-01T09:00:00Z',
  }).expect(400);
  await expectUntouched();
});

it('allows the same moment, and a lone date when the other is not set', async () => {
  const { cookie } = await signIn();
  const moment = '2027-02-01T09:00:00Z';
  await patchSettings(cookie, { startsAt: moment, endsAt: moment }).expect(200);
  await patchSettings(cookie, { startsAt: null }).expect(200);
  await patchSettings(cookie, { endsAt: '2027-01-01T09:00:00Z' }).expect(200);
});

function patchSettings(cookie: string, body: unknown, query = '') {
  return request(app)
    .patch(`${path}${query}`)
    .set('Cookie', cookie)
    .set('Origin', origin)
    .send(body as object);
}

function patchRaw(cookie: string, type: string, payload: string) {
  return request(app)
    .patch(path)
    .set('Cookie', cookie)
    .set('Origin', origin)
    .type(type)
    .send(payload)
    .expect(hasError('validation_failed'));
}

async function expectUntouched() {
  expect(await db.settings.count()).toBe(0);
  expect(await db.adminLog.count()).toBe(0);
}

async function signIn(
  user: Pick<User, 'email' | 'emailVerified' | 'role'> = {
    email: `admin-${userId}@example.com`,
    emailVerified: true,
    role: 'admin',
  },
) {
  await db.user.create({ data: { id: userId, name: 'Organizer', ...user } });
  const { test } = await testAuth.$context;
  const { cookies } = await test.login({ userId });
  const [cookie] = cookies;
  return { cookie: `${cookie.name}=${cookie.value}` };
}
