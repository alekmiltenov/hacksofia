import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { app } from '../app.js';
import { authOrigin } from '../lib/auth.js';
import { db } from '../lib/db.js';
import { TERMS_VERSION } from '../schemas/profile.js';
import { loginSession } from '../../test/login.js';

const userId = randomUUID();
const otherId = randomUUID();
const email = `${userId}@example.com`;

afterEach(async () => {
  await db.user.deleteMany({ where: { id: { in: [userId, otherId] } } });
});

describe('PATCH /api/me', () => {
  it('updates individual fields and reports completion from the stored profile', async () => {
    const { cookie, patch } = await signIn();
    const initial = await request(app)
      .get('/api/me')
      .set('Cookie', cookie)
      .expect(200);
    expect(initial.body).toMatchObject({ user: { isProfileComplete: false } });
    const partial = await patch({ name: ' AB ' }).expect(200);
    expect(partial.body).toMatchObject({
      user: { name: 'AB', skills: [], isProfileComplete: false },
    });

    const fields = {
      school: 'S'.repeat(100),
      grade: 'uni6',
      skills: ['frontend', 'ai_ml'],
      tshirtSize: 'XXL',
      phone: '+123456789012345',
      termsVersion: TERMS_VERSION,
    };
    const saved = await patch(fields)
      .expect('Cache-Control', 'no-store')
      .expect(200);
    const expected = {
      user: {
        id: userId,
        email,
        name: 'AB',
        ...fields,
        github: null,
        bio: null,
        avatar: null,
        allergies: null,
        termsAcceptedAt: expect.any(String) as unknown,
        allergiesConsentAt: null,
        locale: 'en',
        role: 'participant',
        placedInTeamId: null,
        isProfileComplete: true,
      },
      team: null,
      joinRequests: [],
      invitations: [],
    };
    expect(saved.body).toEqual(expected);
    await request(app)
      .get('/api/me')
      .set('Cookie', cookie)
      .expect(200, saved.body);
    await patch({}).expect(400);
  });

  it('returns the profile saved by each concurrent update', async () => {
    const { patch } = await signIn();
    const names = ['First Name', 'Second Name'];
    const responses = await Promise.all(
      names.map((name) => patch({ name }).expect(200)),
    );
    for (const [index, response] of responses.entries()) {
      expect(response.body).toMatchObject({ user: { name: names[index] } });
    }
  });

  it('preserves omitted optional fields and clears fields explicitly set to null', async () => {
    const { patch } = await signIn();
    const fields = {
      github: `a-${'b'.repeat(37)}`,
      bio: 'B'.repeat(300),
      allergies: 'A'.repeat(200),
    };
    const saved = await patch({
      ...fields,
      allergiesConsent: true,
      termsVersion: TERMS_VERSION,
      name: 'N'.repeat(60),
      school: 'SO',
      grade: '8',
      skills: ['backend'],
      tshirtSize: 'XS',
      phone: '0888888',
    }).expect(200);
    expect(saved.body).toMatchObject({
      user: { ...fields, isProfileComplete: true },
    });

    const cleared = await patch({
      github: null,
      bio: null,
      avatar: null,
      locale: 'en',
    }).expect(200);
    expect(cleared.body).toMatchObject({
      user: {
        github: null,
        bio: null,
        avatar: null,
        allergies: fields.allergies,
        locale: 'en',
        isProfileComplete: true,
      },
    });
    await patch({ allergies: null }).expect(200);
    expect(
      await db.user.findUniqueOrThrow({ where: { id: userId } }),
    ).toMatchObject({ github: null, bio: null, allergies: null });
  });

  it('keeps line breaks in the bio and the allergies', async () => {
    const { patch } = await signIn();
    const fields = { bio: 'One\nTwo', allergies: 'Nuts\nMilk' };
    const saved = await patch({ ...fields, allergiesConsent: true }).expect(
      200,
    );
    expect(saved.body).toMatchObject({ user: fields });
  });

  it('dismisses the notice about the team an admin put the user in, and cannot set it', async () => {
    const { patch } = await signIn();
    const where = { id: userId };
    await db.user.update({ where, data: { placedInTeamId: 'team' } });
    await patch({ placedInTeamId: 'other' }).expect(400);
    await patch({ bio: 'Hello' })
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({ user: { placedInTeamId: 'team' } });
      });
    await patch({ placedInTeamId: null })
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({ user: { placedInTeamId: null } });
      });
  });

  it('is incomplete until the participant agrees to the current terms', async () => {
    const { patch } = await signIn();
    await db.user.update({
      where: { id: userId },
      data: {
        name: 'Participant Name',
        school: 'School Name',
        grade: '10',
        skills: ['backend'],
        tshirtSize: 'M',
        phone: '+359888888888',
        termsVersion: '2026-01-01',
        termsAcceptedAt: new Date('2026-01-02'),
      },
    });
    const unchanged = await patch({ bio: 'Hello' }).expect(200);
    expect(unchanged.body).toMatchObject({
      user: {
        termsVersion: '2026-01-01',
        termsAcceptedAt: '2026-01-02T00:00:00.000Z',
        isProfileComplete: false,
      },
    });

    const startedAt = new Date();
    await patch({ termsVersion: TERMS_VERSION }).expect(200);
    const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
    expect(user.termsVersion).toBe(TERMS_VERSION);
    expect(user.termsAcceptedAt! >= startedAt).toBe(true);
  });

  it('keeps the first allergies consent and deletes it with the allergies', async () => {
    const { patch } = await signIn();
    const allergies = { allergies: 'Nuts', allergiesConsent: true };
    const getConsent = async () =>
      (await db.user.findUniqueOrThrow({ where: { id: userId } }))
        .allergiesConsentAt;
    await patch(allergies).expect(200);
    const first = await getConsent();
    expect(first).toBeInstanceOf(Date);

    await patch({ ...allergies, allergies: 'Nuts, milk' }).expect(200);
    await patch({ bio: 'Hello' }).expect(200);
    expect(await getConsent()).toEqual(first);

    await patch({ allergies: null }).expect(200);
    expect(await getConsent()).toBeNull();
  });

  it.each([
    [{ name: '  ' }, 'name', 'too_short'],
    [{ name: 'N'.repeat(61) }, 'name', 'too_long'],
    [{ school: 'S' }, 'school', 'too_short'],
    [{ school: 'S'.repeat(101) }, 'school', 'too_long'],
    [{ grade: 8 }, 'grade', 'invalid'],
    [{ grade: 'uni7' }, 'grade', 'invalid'],
    [{ skills: [] }, 'skills', 'too_short'],
    [{ skills: ['backend', 'backend'] }, 'skills', 'invalid'],
    [{ skills: ['backend', 'unknown'] }, 'skills.1', 'invalid'],
    [{ github: 'bad--handle' }, 'github', 'invalid'],
    [{ github: 'a'.repeat(40) }, 'github', 'too_long'],
    [{ bio: 'B'.repeat(301) }, 'bio', 'too_long'],
    [{ allergies: 'A'.repeat(201) }, 'allergies', 'too_long'],
    [{ bio: '   ' }, 'bio', 'too_short'],
    [{ allergies: '' }, 'allergies', 'too_short'],
    [{ name: 'Ada\ud800' }, 'name', 'invalid'],
    [{ name: 'Ada\nLovelace' }, 'name', 'invalid'],
    [{ name: 'Ada\u2028Lovelace' }, 'name', 'invalid'],
    [{ name: 'Ada\u202Eevol' }, 'name', 'invalid'],
    [{ name: '\u200B\u200B' }, 'name', 'too_short'],
    [{ school: 'School\nTwo' }, 'school', 'invalid'],
    [{ school: 'School\ud800' }, 'school', 'invalid'],
    [{ bio: 'Bio\ud800' }, 'bio', 'invalid'],
    [{ allergies: 'Nuts\ud800' }, 'allergies', 'invalid'],
    [{ bio: 'Embedded\0null' }, 'bio', 'invalid'],
    [{ tshirtSize: 'XXXL' }, 'tshirtSize', 'invalid'],
    [{ phone: '+359abc' }, 'phone', 'invalid'],
    [{ phone: '123456' }, 'phone', 'invalid'],
    [{ phone: '+1234567890123456' }, 'phone', 'invalid'],
    [{ phone: null }, 'phone', 'invalid'],
    [{ locale: 'fr' }, 'locale', 'invalid'],
    [{ termsVersion: '2026-01-01' }, 'termsVersion', 'invalid'],
    [{ termsVersion: null }, 'termsVersion', 'invalid'],
    [{ allergies: 'Nuts' }, 'allergiesConsent', 'invalid'],
    [
      { allergies: 'Nuts', allergiesConsent: false },
      'allergiesConsent',
      'invalid',
    ],
    [{ allergiesConsent: true }, 'allergiesConsent', 'invalid'],
    [[], '', 'invalid'],
  ])('rejects invalid input %j', async (body, field, code) => {
    const { patch } = await signIn();
    const response = await patch(body).expect(400);
    expect(response.body).toMatchObject({
      error: 'validation_failed',
      fields: { [field]: code },
    });
  });

  it('rejects identity and membership changes and updates only the signed-in user', async () => {
    const { patch } = await signIn();
    const other = await db.user.create({
      data: {
        id: otherId,
        name: 'Other User',
        email: `${otherId}@example.com`,
        phone: '+359888888888',
      },
    });
    const protectedFields = {
      id: otherId,
      email: 'master@example.com',
      emailVerified: true,
      role: 'admin',
      teamId: 'team',
      extra: 'field',
    };
    const invalid = await patch({
      ...protectedFields,
      name: 'Rejected Name',
    }).expect(400);
    expect(invalid.body).toMatchObject({
      error: 'validation_failed',
      fields: Object.fromEntries(
        Object.keys(protectedFields).map((field) => [field, 'unknown_field']),
      ),
    });
    await patch({ name: 'Rejected Name' }).query({ id: otherId }).expect(400);
    expect(
      await db.user.findUniqueOrThrow({ where: { id: userId } }),
    ).toMatchObject({
      name: '',
      email,
      role: 'participant',
      emailVerified: false,
    });

    const valid = await patch({ name: 'Updated Name' }).expect(200);
    expect(valid.body).toMatchObject({
      user: { id: userId, name: 'Updated Name', phone: null },
    });
    expect(await db.user.findUniqueOrThrow({ where: { id: otherId } })).toEqual(
      other,
    );
  });

  it('requires an active session', async () => {
    const { cookie, patch, session } = await signIn();
    const body = { name: 'New Name' };
    const anonymous = await request(app)
      .patch('/api/me')
      .send(body)
      .expect(401);
    expect(anonymous.body).toMatchObject({ error: 'not_logged_in' });
    await patch(body).set('Cookie', `${cookie}invalid`).expect(401);
    await db.session.update({
      where: { id: session.id },
      data: { expiresAt: new Date(0) },
    });
    await patch(body).expect(401);
    expect(
      await db.user.findUniqueOrThrow({ where: { id: userId } }),
    ).toMatchObject({ name: '' });
  });

  it('requires a matching Origin header after checking the session', async () => {
    const { cookie } = await signIn();
    for (const origin of [undefined, 'https://other.example']) {
      const patch = request(app)
        .patch('/api/me')
        .set('Cookie', cookie)
        .send({ name: 'Rejected Name' });
      if (origin) patch.set('Origin', origin);
      const response = await patch.expect(403);
      expect(response.body).toMatchObject({ error: 'forbidden' });
    }
    expect(
      await db.user.findUniqueOrThrow({ where: { id: userId } }),
    ).toMatchObject({ name: '' });
  });

  it('requires a JSON object body', async () => {
    const { cookie } = await signIn();
    await request(app)
      .patch('/api/me')
      .set('Origin', authOrigin)
      .set('Cookie', cookie)
      .expect(400);
    await request(app)
      .patch('/api/me')
      .set('Origin', authOrigin)
      .set('Cookie', cookie)
      .type('text')
      .send('{}')
      .expect(400);
  });
});

async function signIn() {
  await db.user.create({
    data: {
      id: userId,
      name: '',
      email,
      image: 'https://example.com/private.png',
    },
  });
  const { cookie, session } = await loginSession(userId);
  const patch = (body: object) =>
    request(app)
      .patch('/api/me')
      .set('Origin', authOrigin)
      .set('Cookie', cookie)
      .send(body);
  return { cookie, patch, session };
}
