import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaPg } from '@prisma/adapter-pg';
import { expect, it } from 'vitest';
import { Prisma, PrismaClient } from '../generated/prisma/client.js';
import { db } from './db.js';

const TEAM_MIGRATION = '20261212110000_team_membership';

it('preserves existing participants as teamless when migrating', async () => {
  const schema = `team_schema_upgrade_test_${randomUUID().replaceAll('-', '')}`;
  // PostgreSQL cannot bind identifiers. The schema name comes from a UUID.
  const schemaIdentifier = Prisma.raw(`"${schema}"`);
  const url = new URL(process.env.DATABASE_URL ?? '');
  url.searchParams.set('schema', schema);
  const upgradeDb = new PrismaClient({
    adapter: new PrismaPg({ connectionString: url.href }, { schema }),
  });
  const prismaCli = createRequire(import.meta.url).resolve(
    'prisma/build/index.js',
  );
  const prisma = fileURLToPath(new URL('../../prisma', import.meta.url));
  const migrations = join(prisma, 'migrations');
  const scratch = mkdtempSync(join(tmpdir(), 'hacksofia-team-upgrade-'));
  const staged = join(scratch, 'migrations');
  const config = join(scratch, 'prisma.config.ts');
  const env = { ...process.env, DATABASE_URL: url.href };
  const deploy = () =>
    execFileSync(
      process.execPath,
      [prismaCli, 'migrate', 'deploy', '--config', config],
      { env },
    );

  try {
    mkdirSync(staged);
    for (const entry of readdirSync(migrations)) {
      if (entry < TEAM_MIGRATION || entry === 'migration_lock.toml') {
        cpSync(join(migrations, entry), join(staged, entry), {
          recursive: true,
        });
      }
    }
    writeFileSync(
      config,
      `export default {
        schema: ${JSON.stringify(join(prisma, 'schema.prisma'))},
        migrations: { path: 'migrations' },
        datasource: { url: process.env.DATABASE_URL },
      };\n`,
    );

    await db.$executeRaw`CREATE SCHEMA ${schemaIdentifier}`;
    try {
      deploy();
      const participant = {
        id: 'existing',
        name: 'Existing',
        email: 'existing@example.com',
      };
      await upgradeDb.$transaction([
        upgradeDb.$queryRaw`SELECT set_config('search_path', ${schema}, true)`,
        upgradeDb.user.create({ data: participant, select: { id: true } }),
      ]);
      cpSync(join(migrations, TEAM_MIGRATION), join(staged, TEAM_MIGRATION), {
        recursive: true,
      });
      deploy();

      // Columns added by later migrations do not exist at this point.
      expect(
        await upgradeDb.user.findUniqueOrThrow({
          where: { id: participant.id },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            teamId: true,
          },
        }),
      ).toEqual({ ...participant, role: 'participant', teamId: null });
      expect(await upgradeDb.team.count()).toBe(0);
    } finally {
      try {
        await upgradeDb.$disconnect();
      } finally {
        await db.$executeRaw`DROP SCHEMA ${schemaIdentifier} CASCADE`;
      }
    }
  } finally {
    rmSync(scratch, { recursive: true });
  }
}, 30_000);
