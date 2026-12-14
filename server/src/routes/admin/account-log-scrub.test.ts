import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { beforeEach, expect, it } from 'vitest';
import { adminId, write } from '../../../test/admin-users.js';
import { email, signInByEmail, subject } from '../../../test/google-sign-in.js';
import { app } from '../../app.js';
import { authOrigin } from '../../lib/auth.js';
import { db } from '../../lib/db.js';

const privateValues = {
  phone: '+359888123456',
  allergies: 'Peanuts',
  tshirtSize: 'XL',
};
const marked = {
  phone: '[deleted]',
  allergies: '[deleted]',
  tshirtSize: '[deleted]',
};
// Repeated 0xfb bytes encode to both `-` and `_`.
const avatar = `v1.${Buffer.alloc(640, 0xfb).toString('base64url')}`;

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
  const before = await findLogs();

  await write('delete', userId).expect(204);

  const logs = await findLogs();
  const changedLater = { email: '[deleted]', phone: '[deleted]' };
  expect(logs.slice(0, 3)).toEqual([
    { ...before[0], before: marked, after: marked },
    { ...before[1], before: changedLater, after: changedLater },
    before[2],
  ]);
  expect(logs[3]).toMatchObject({
    action: 'user.delete',
    targetId: userId,
    before: { id: userId },
    after: null,
  });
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
  expect(log.after).toEqual(marked);
});

it('replaces a drawing an admin removed', async () => {
  await request(app)
    .patch('/api/me')
    .set('Cookie', userCookie)
    .set('Origin', authOrigin)
    .send({ avatar })
    .expect(200);
  await write('patch', userId).send({ avatar: null }).expect(200);
  const [entry] = await findLogs();
  expect(entry).toMatchObject({ before: { avatar }, after: { avatar: null } });

  await write('delete', userId).expect(204);

  const [scrubbed] = await findLogs();
  expect(scrubbed).toEqual({
    ...entry,
    before: { avatar: '[deleted]' },
    after: { avatar: '[deleted]' },
  });
  expect(JSON.stringify(await findLogs())).not.toContain(avatar.slice(3, 40));
});

it('scrubs thousands of entries well inside the transaction timeout', async () => {
  const entry = {
    adminId,
    action: 'user.update',
    targetType: 'user',
    targetId: userId,
    before: privateValues,
    after: privateValues,
  };
  await db.adminLog.createMany({ data: Array(3000).fill(entry) });
  const startedAt = performance.now();

  await write('delete', userId).expect(204);

  // Interactive transactions time out after 5 seconds.
  expect(performance.now() - startedAt).toBeLessThan(2500);
  const scrubbed = await db.adminLog.count({
    where: { targetId: userId, before: { equals: marked } },
  });
  expect(scrubbed).toBe(3000);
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
