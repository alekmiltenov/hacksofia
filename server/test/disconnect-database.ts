import { afterAll } from 'vitest';
import { db } from '../src/lib/db.js';

afterAll(() => db.$disconnect());
