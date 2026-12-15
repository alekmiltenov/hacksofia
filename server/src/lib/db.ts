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
      // Reusing named statements saves database CPU. Only SELECTs without an
      // IN (...) list: the text of an update or a list changes with the request,
      // and each connection would keep every version in the small database's
      // memory. Raw queries must list their columns, because a kept SELECT *
      // fails once a migration adds one.
      statementNameGenerator: ({ sql }) =>
        /^\s*SELECT/.test(sql) && !/ IN \(\$\d/.test(sql)
          ? hash('sha1', sql)
          : '',
    },
  ),
  transactionOptions,
});

export const googleSignInDb = new PrismaClient({
  adapter: new PrismaPg({ ...poolOptions, max: 5 }),
  transactionOptions,
});

// One connection of its own, so the health check answers while the pools above are full.
// The limits make it answer 503 while the database is down; no test waits for them.
export const healthDb = new PrismaClient({
  adapter: new PrismaPg({
    connectionString,
    connectionTimeoutMillis: 5000,
    query_timeout: 5000,
    max: 1,
  }),
});
