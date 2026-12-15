import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { expect, it } from 'vitest';
import { adminCookie, adminId, write } from '../../../test/admin-users.js';
import {
  completeGoogle,
  confirmEmailLink,
  email,
  expectUser,
  masterEmail,
  requestEmailLink,
  sessionCookie,
  signInByEmail,
  subject,
} from '../../../test/google-sign-in.js';
import { app } from '../../app.js';
import { authOrigin } from '../../lib/auth.js';
import { db } from '../../lib/db.js';
import { TERMS_VERSION } from '../../schemas/profile.js';
import { hasError } from '../../../test/has-error.js';

it('requires an admin session and the site origin for both writes', async () => {
  const participant = await signInByEmail(email);
  const path = `/api/admin/users/${randomUUID()}`;
  for (const method of ['patch', 'delete'] as const) {
    await request(app)
      [method](path)
      .set('Origin', authOrigin)
      .expect(401)
      .expect(hasError('not_logged_in'));
    await request(app)
      [method](path)
      .set('Origin', authOrigin)
      .set('Cookie', participant)
      .expect(403)
      .expect(hasError('forbidden'));
    await request(app)
      [method](path)
      .set('Cookie', adminCookie)
      .expect(403)
      .expect(hasError('forbidden'));
  }
});

it('rejects invalid input and missing users', async () => {
  const id = randomUUID();
  for (const body of [
    {},
    { role: 'admin' },
    { email: 'bad email' },
    { skills: [] },
    { name: 'Ada\nLovelace' },
    { name: 'Ada\u202Eevol' },
  ]) {
    await write('patch', id)
      .send(body)
      .expect(400)
      .expect(hasError('validation_failed'));
  }
  await write('patch', id)
    .query({ role: 'admin' })
    .send({ name: 'Valid name' })
    .expect(400);
  await write('delete', id)
    .send({})
    .expect(400)
    .expect(hasError('validation_failed'));
  await write('delete', id).query({ extra: true }).expect(400);
  await write('delete', '%20').expect(400);
  await write('patch', id)
    .send({ name: 'Valid name' })
    .expect(404)
    .expect(hasError('not_found'));
  await write('delete', id).expect(404).expect(hasError('not_found'));
  expect(await db.adminLog.count({ where: { adminId } })).toBe(0);
});

it('edits private profile fields and audits only saved values that changed', async () => {
  const cookie = await signInByEmail(email);
  const user = await db.user.update({
    where: { email },
    data: {
      name: 'Old name',
      skills: ['backend'],
      allergies: 'Peanuts',
      allergiesConsentAt: new Date(),
      termsVersion: TERMS_VERSION,
    },
  });
  const patch = {
    name: 'New name',
    school: 'School',
    grade: '10',
    github: 'octocat',
    bio: 'Working on an app',
    tshirtSize: 'M',
    allergies: null,
    phone: '+359888123456',
    locale: 'bg',
  };
  await write('patch', user.id)
    .send({ ...patch, skills: ['backend'], email: ` ${email.toUpperCase()} ` })
    .expect('Cache-Control', 'no-store')
    .expect(200)
    .expect(({ body }) => {
      expect(body).toMatchObject({
        user: {
          ...patch,
          email,
          allergiesConsentAt: null,
          isProfileComplete: true,
          role: 'participant',
        },
      });
    });
  await expectUser(cookie, { ...patch, email });
  const log = await db.adminLog.findFirstOrThrow({ where: { adminId } });
  expect(log).toMatchObject({
    action: 'user.update',
    targetId: user.id,
    targetType: 'user',
  });
  expect(log.before).toEqual({
    name: 'Old name',
    school: null,
    grade: null,
    github: null,
    bio: null,
    tshirtSize: null,
    allergies: '[text]',
    phone: null,
    locale: 'en',
  });
  expect(log.after).toEqual(patch);
});

it('lets an admin correct allergies but not agree for the participant', async () => {
  await signInByEmail(email);
  const allergiesConsentAt = new Date();
  const { id } = await db.user.update({
    where: { email },
    data: { allergies: 'Penuts', allergiesConsentAt },
  });
  for (const consent of [
    { termsVersion: TERMS_VERSION },
    { allergies: 'Peanuts', allergiesConsent: true },
  ]) {
    await write('patch', id)
      .send(consent)
      .expect(400)
      .expect(hasError('validation_failed'));
  }
  await write('patch', id).send({ allergies: 'Peanuts' }).expect(200);
  expect(await db.user.findUniqueOrThrow({ where: { id } })).toMatchObject({
    allergies: 'Peanuts',
    allergiesConsentAt,
    termsVersion: null,
  });
});

it('logs that allergies were set, changed or emptied, never what they say', async () => {
  await signInByEmail(email);
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  for (const text of ['Peanuts', 'Gluten', null]) {
    await write('patch', user.id).send({ allergies: text }).expect(200);
  }

  const logs = await db.adminLog.findMany({
    where: { adminId, targetId: user.id },
    orderBy: { createdAt: 'asc' },
  });
  expect(logs.map(({ before, after }) => [before, after])).toEqual([
    [{ allergies: null }, { allergies: '[text]' }],
    [{ allergies: '[text]' }, { allergies: '[changed text]' }],
    [{ allergies: '[text]' }, { allergies: null }],
  ]);
  expect(JSON.stringify(logs)).not.toMatch(/Peanuts|Gluten/);
});

it('rejects a normalized duplicate address and protects the master identity', async () => {
  await signInByEmail(email);
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  const master = await db.user.create({
    data: { id: randomUUID(), email: masterEmail, name: 'Master' },
  });
  await write('patch', user.id)
    .send({ email: ` ${masterEmail.toUpperCase()} ` })
    .expect(409)
    .expect(hasError('email_taken'));
  await write('patch', master.id)
    .send({ email: `${subject}-new@example.com` })
    .expect(403)
    .expect(hasError('forbidden'));
  await write('delete', master.id).expect(403).expect(hasError('forbidden'));
  await db.user.delete({ where: { id: master.id } });
  await write('patch', user.id)
    .send({ email: masterEmail })
    .expect(403)
    .expect(hasError('forbidden'));
  expect(await db.adminLog.count({ where: { adminId } })).toBe(0);
});

it('requires a leader to transfer or be alone, then deletes the account, team and credentials', async () => {
  const cookie = sessionCookie(await completeGoogle());
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  const token = await requestEmailLink(email);
  const team = await db.$transaction(async (tx) => {
    const team = await tx.team.create({
      data: {
        name: `Team ${subject.slice(0, 8)}`,
        leaderId: user.id,
        inviteToken: subject,
      },
    });
    await tx.user.update({
      where: { id: user.id },
      data: { teamId: team.id, phone: '+359888123456' },
    });
    await tx.user.update({ where: { id: adminId }, data: { teamId: team.id } });
    return team;
  });
  try {
    await write('delete', user.id)
      .expect(409)
      .expect(hasError('leader_must_transfer'));
    await expectUser(cookie, { id: user.id });
    expect(await db.adminLog.count({ where: { adminId } })).toBe(0);
    await db.user.update({ where: { id: adminId }, data: { teamId: null } });
    await write('delete', user.id)
      .expect('Cache-Control', 'no-store')
      .expect(204);
    expect(await db.team.findUnique({ where: { id: team.id } })).toBeNull();
    expect(await db.user.findUnique({ where: { id: user.id } })).toBeNull();
    expect(await db.session.count({ where: { userId: user.id } })).toBe(0);
    expect(await db.account.count({ where: { userId: user.id } })).toBe(0);
    await confirmEmailLink(token)
      .expect(400)
      .expect(hasError('invalid_sign_in_link'));
    const logs = await db.adminLog.findMany({ where: { adminId } });
    expect(logs).toHaveLength(2);
    expect(logs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          adminId,
          action: 'team.delete',
          targetType: 'team',
          targetId: team.id,
          before: {
            id: team.id,
            name: team.name,
            leaderId: user.id,
            memberIds: [user.id],
            trackId: null,
            mentorId: null,
            // Scrubbed with the account, which was the team's only member.
            stack: '[deleted]',
            openRoles: '[deleted]',
            targetSize: null,
            project: {
              title: '[deleted]',
              description: '[deleted]',
              repoUrl: '[deleted]',
              websiteUrl: '[deleted]',
              snapshotSha: '[deleted]',
              snapshotAt: '[deleted]',
            },
            results: [],
          },
          after: null,
        }),
        expect.objectContaining({
          adminId,
          action: 'user.delete',
          targetType: 'user',
          targetId: user.id,
          before: { id: user.id },
          after: null,
        }),
      ]),
    );
  } finally {
    await db.team.deleteMany({ where: { id: team.id } });
  }
});

it('rejects a plain admin deleting another admin or themselves without changing data or writing a log', async () => {
  const cookie = await signInByEmail(email);
  const otherAdmin = await db.user.update({
    where: { email },
    data: { role: 'admin' },
  });
  await write('delete', otherAdmin.id)
    .expect(403)
    .expect(hasError('forbidden'));
  expect(await db.user.findUnique({ where: { id: otherAdmin.id } })).toEqual(
    otherAdmin,
  );
  await expectUser(cookie, { id: otherAdmin.id, role: 'admin' });

  await write('delete', adminId).expect(403).expect(hasError('forbidden'));
  await expectUser(adminCookie, { id: adminId, role: 'admin' });
  expect(await db.adminLog.count({ where: { adminId } })).toBe(0);
});

it('lets the master admin delete a plain admin account', async () => {
  const cookie = await signInByEmail(masterEmail);
  const master = await db.user.findUniqueOrThrow({
    where: { email: masterEmail },
  });
  try {
    await request(app)
      .delete(`/api/admin/users/${adminId}`)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .expect('Cache-Control', 'no-store')
      .expect(204);
    expect(await db.user.findUnique({ where: { id: adminId } })).toBeNull();
    await request(app)
      .get('/api/me')
      .set('Cookie', adminCookie)
      .expect(200, { user: null });
    const log = await db.adminLog.findFirstOrThrow({
      where: { adminId: master.id, targetId: adminId },
    });
    expect(log).toMatchObject({
      action: 'user.delete',
      targetType: 'user',
      targetId: adminId,
      after: null,
    });
  } finally {
    await db.adminLog.deleteMany({
      where: { adminId: master.id, targetId: adminId },
    });
  }
});
