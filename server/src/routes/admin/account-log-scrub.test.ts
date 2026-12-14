import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { beforeEach, expect, it } from 'vitest';
import { adminCookie, adminId, write } from '../../../test/admin-users.js';
import { email, signInByEmail, subject } from '../../../test/google-sign-in.js';
import { app } from '../../app.js';
import { authOrigin } from '../../lib/auth.js';
import { db } from '../../lib/db.js';

const privateValues = {
  phone: '+359888123456',
  allergies: 'Peanuts',
  tshirtSize: 'XL',
};

let userId: string;
let userCookie: string;
let otherId: string;

beforeEach(async () => {
  userCookie = await signInByEmail(email);
  userId = (await db.user.findUniqueOrThrow({ where: { email } })).id;
  otherId = randomUUID();
  await db.user.create({
    data: { id: otherId, email: `${subject}-other@example.com`, name: 'Other' },
  });
});

it('replaces only the deleted account’s values and keeps the audit trail', async () => {
  await write('patch', userId).send(privateValues).expect(200);
  await write('patch', userId)
    .send({ email: `${subject}-new@example.com`, phone: '+359888000000' })
    .expect(200);
  await write('patch', otherId).send(privateValues).expect(200);
  // The team.create and team.delete snapshots refer to the user by id.
  await request(app)
    .post('/api/admin/teams')
    .set('Cookie', adminCookie)
    .set('Origin', authOrigin)
    .send({ name: `Team ${subject.slice(0, 8)}`, leaderId: userId })
    .expect(201);
  const before = await findLogs();

  await write('delete', userId).expect(204);

  const logs = await findLogs();
  const marked = {
    phone: '[deleted]',
    allergies: '[deleted]',
    tshirtSize: '[deleted]',
  };
  const changedLater = { email: '[deleted]', phone: '[deleted]' };
  expect(logs.slice(0, 4)).toEqual([
    { ...before[0], before: marked, after: marked },
    { ...before[1], before: changedLater, after: changedLater },
    before[2],
    before[3],
  ]);
  expect(logs.slice(4)).toMatchObject([
    { action: 'team.delete', before: { leaderId: userId } },
    { action: 'user.delete', targetId: userId, after: null },
  ]);
  expect(logs[5].before).toEqual({ id: userId });
});

it('also scrubs when the user deletes their own account', async () => {
  await write('patch', userId).send(privateValues).expect(200);

  await request(app)
    .delete('/api/me')
    .set('Cookie', userCookie)
    .set('Origin', authOrigin)
    .expect(204);

  const [log, ...rest] = await findLogs();
  expect(rest).toEqual([]);
  expect(log.after).toEqual({
    phone: '[deleted]',
    allergies: '[deleted]',
    tshirtSize: '[deleted]',
  });
});

it('keeps the values if the deletion rolls back', async () => {
  await write('patch', userId).send(privateValues).expect(200);
  const before = await findLogs();
  // The user.delete entry is written after the scrub in the same transaction.
  await db.$executeRaw`
    CREATE FUNCTION fail_delete_log() RETURNS trigger LANGUAGE plpgsql AS
    $$ BEGIN RAISE EXCEPTION 'admin log failure'; END $$`;
  await db.$executeRaw`
    CREATE TRIGGER fail_delete_log BEFORE INSERT ON "AdminLog"
    FOR EACH ROW EXECUTE FUNCTION fail_delete_log()`;
  try {
    await write('delete', userId).expect(500);
  } finally {
    await db.$executeRaw`DROP TRIGGER fail_delete_log ON "AdminLog"`;
    await db.$executeRaw`DROP FUNCTION fail_delete_log()`;
  }

  expect(await findLogs()).toEqual(before);
});

function findLogs() {
  return db.adminLog.findMany({
    where: { adminId },
    orderBy: { createdAt: 'asc' },
  });
}
