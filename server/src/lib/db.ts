import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL is required.');
}

const poolOptions = { connectionString, connectionTimeoutMillis: 5000 };
const transactionOptions = { maxWait: 5000 };

// Render's ~100 connections leave room for both pools across two deploy instances and migrations.
export const db = new PrismaClient({
  adapter: new PrismaPg({ ...poolOptions, max: 20 }),
  transactionOptions,
});

export const googleSignInDb = new PrismaClient({
  adapter: new PrismaPg({ ...poolOptions, max: 5 }),
  transactionOptions,
});
