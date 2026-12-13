import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeEach } from 'vitest';
import { app } from '../src/app.js';
import { authOrigin } from '../src/lib/auth.js';
import { db } from '../src/lib/db.js';
import { signInByEmail, subject } from './google-sign-in.js';

export let adminId: string;
export let adminCookie: string;

beforeEach(async () => {
  adminId = randomUUID();
  const email = `${subject}-admin@example.com`;
  await db.user.create({
    data: { id: adminId, email, name: 'Test admin', role: 'admin' },
  });
  adminCookie = await signInByEmail(email);
});

afterEach(async () => {
  await db.adminLog.deleteMany({ where: { adminId } });
  await db.verification.deleteMany({ where: { value: { contains: subject } } });
});

export function write(method: 'patch' | 'delete', id: string) {
  return request(app)
    [method](`/api/admin/users/${id}`)
    .set('Cookie', adminCookie)
    .set('Origin', authOrigin);
}
