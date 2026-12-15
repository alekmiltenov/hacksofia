import { hash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { db } from './db.js';

type PreparedStatement = { name: string; statement: string; uses: number };

// pg_prepared_statements lists the statements of the connection that asks.
const readPrepared = (tx: Pick<typeof db, '$queryRaw'>, table: string) =>
  tx.$queryRaw<PreparedStatement[]>`
    SELECT name, statement, (generic_plans + custom_plans)::int AS uses
    FROM pg_prepared_statements
    WHERE statement LIKE ${`%"${table}"%`}`;

describe('db prepared statements', () => {
  it('prepares a query once and reuses it', async () => {
    await db.$transaction(async (tx) => {
      const find = () =>
        tx.settings.findUnique({ where: { id: 1 }, select: { id: true } });

      await find();
      const [first] = await readPrepared(tx, 'Settings');
      await find();
      const [second] = await readPrepared(tx, 'Settings');

      expect(first.name).toBe(hash('sha1', first.statement));
      expect(second.name).toBe(first.name);
      expect(second.uses).toBe(first.uses + 1);
    });
  });

  it('does not keep a query with an IN list', async () => {
    await db.$transaction(async (tx) => {
      await tx.track.findMany({ where: { id: { in: ['a', 'b', 'c'] } } });

      expect(await readPrepared(tx, 'Track')).toEqual([]);
    });
  });

  it('does not keep an update', async () => {
    await db.$transaction(async (tx) => {
      await tx.track.updateMany({ where: { id: 'a' }, data: { nameBg: 'A' } });

      expect(await readPrepared(tx, 'Track')).toEqual([]);
    });
  });
});
