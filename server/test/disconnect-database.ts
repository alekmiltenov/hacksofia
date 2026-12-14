import { afterAll } from 'vitest';
import { db, googleSignInDb } from '../src/lib/db.js';

afterAll(async () => {
  await Promise.all([db.$disconnect(), googleSignInDb.$disconnect()]);
});
