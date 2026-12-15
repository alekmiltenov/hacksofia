import { hash } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL is required.');
}

// When many people act in the same second, requests wait for a connection instead of failing.
const poolOptions = { connectionString, connectionTimeoutMillis: 30000 };
const transactionOptions = { maxWait: 30000 };

// Render's ~100 connections leave room for all three pools across two deploy instances and migrations.
export const db = new PrismaClient({
  adapter: new PrismaPg(
    { ...poolOptions, max: 20 },
    {
      // Reusing named statements saves database CPU. IN (...) lists are left
      // unnamed: every list length is a new statement that each connection
      // would keep, and the small database has little memory for them.
      statementNameGenerator: ({ sql }) =>
        / IN \(\$\d/.test(sql) ? '' : hash('sha1', sql),
    },
  ),
  transactionOptions,
});

export const googleSignInDb = new PrismaClient({
  adapter: new PrismaPg({ ...poolOptions, max: 5 }),
  transactionOptions,
});

// One connection of its own, so the health check answers while the pools above are full.
export const healthDb = new PrismaClient({
  adapter: new PrismaPg({
    connectionString,
    connectionTimeoutMillis: 5000,
    query_timeout: 5000,
    max: 1,
  }),
});
