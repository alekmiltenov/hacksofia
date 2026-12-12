import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { db } from './db.js';

const prefix = randomUUID().slice(0, 8);

afterEach(async () => {
  await db.$transaction([
    db.team.deleteMany({ where: { leaderId: { startsWith: prefix } } }),
    db.user.deleteMany({ where: { id: { startsWith: prefix } } }),
  ]);
});

describe('team schema', () => {
  it('creates a team and its first membership together', async () => {
    const team = await createTeam('first');

    expect(
      await db.team.findUnique({
        where: { id: team.id },
        include: { leader: true, members: true },
      }),
    ).toMatchObject({
      leader: { id: team.leaderId, teamId: team.id },
      members: [{ id: team.leaderId, teamId: team.id }],
    });
  });

  it('rejects missing teams and leaders who are not members at commit', async () => {
    const teamless = await createUser('teamless');
    const team = await createTeam('first');

    await expect(
      db.user.update({
        where: { id: teamless.id },
        data: { teamId: randomUUID() },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });

    await expect(
      db.team.update({
        where: { id: team.id },
        data: { leaderId: teamless.id },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });

    await expect(
      db.team.create({
        data: {
          name: `${prefix} Second`,
          leaderId: team.leaderId,
          inviteToken: randomUUID(),
        },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });

    await expect(
      db.user.update({
        where: { id: team.leaderId },
        data: { teamId: null },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });

    expect(await db.team.count({ where: { leaderId: team.leaderId } })).toBe(1);
    expect(
      await db.user.findUniqueOrThrow({ where: { id: team.leaderId } }),
    ).toMatchObject({ teamId: team.id });
  });

  it('enforces name and invite token constraints', async () => {
    const first = await createTeam('Първи');
    const second = await createTeam('Second');

    await expect(
      db.team.update({
        where: { id: second.id },
        data: { name: first.name.toUpperCase() },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
    await expect(
      db.team.update({
        where: { id: second.id },
        data: { name: '🧩🧩' },
      }),
    ).rejects.toThrow(/Team_name_length/);
    await expect(
      db.team.update({
        where: { id: second.id },
        data: { inviteToken: first.inviteToken },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
    await expect(db.$executeRaw`
      UPDATE "Team" SET "inviteToken" = NULL WHERE "id" = ${second.id}
    `).rejects.toMatchObject({
      code: 'P2010',
      meta: { driverAdapterError: { cause: { originalCode: '23502' } } },
    });
  });

  it('lets a member take over as the former leader leaves', async () => {
    const team = await createTeam('first');
    const member = await createUser('member', team.id);

    await db.$transaction([
      db.user.update({ where: { id: team.leaderId }, data: { teamId: null } }),
      db.team.update({ where: { id: team.id }, data: { leaderId: member.id } }),
    ]);

    expect(
      await db.team.findUnique({
        where: { id: team.id },
        include: { members: true },
      }),
    ).toMatchObject({ leaderId: member.id, members: [{ id: member.id }] });
  });

  it('limits pending requests per pair and deletes join rows with their user or team', async () => {
    const team = await createTeam('first');
    const first = { teamId: team.id, userId: (await createUser('first')).id };
    const second = { teamId: team.id, userId: (await createUser('second')).id };
    await db.joinRequest.createMany({
      data: [first, second, { ...first, status: 'declined' }],
    });
    await expect(db.joinRequest.create({ data: first })).rejects.toMatchObject({
      code: 'P2002',
    });
    await db.invitation.createMany({ data: [first, second] });

    await db.user.delete({ where: { id: first.userId } });
    expect(await db.joinRequest.count({ where: { teamId: team.id } })).toBe(1);
    expect(await db.invitation.count({ where: { teamId: team.id } })).toBe(1);
    await db.team.delete({ where: { id: team.id } });
    expect(await db.joinRequest.count({ where: { teamId: team.id } })).toBe(0);
    expect(await db.invitation.count({ where: { teamId: team.id } })).toBe(0);
  });

  it('keeps participants and clears their memberships when a team is deleted', async () => {
    const team = await createTeam('first');
    const member = await createUser('member', team.id);

    await db.team.delete({ where: { id: team.id } });

    expect(
      await db.user.findMany({
        where: { id: { in: [team.leaderId, member.id] }, teamId: null },
      }),
    ).toHaveLength(2);
  });

  it('allows a member to be deleted and preserves the team when leader deletion is rejected', async () => {
    const team = await createTeam('first');
    const member = await createUser('member', team.id);
    const remaining = await createUser('remaining', team.id);

    await db.user.delete({ where: { id: member.id } });
    expect(await db.team.findUnique({ where: { id: team.id } })).toMatchObject({
      leaderId: team.leaderId,
    });

    await expect(
      db.user.delete({ where: { id: team.leaderId } }),
    ).rejects.toMatchObject({ code: 'P2003' });
    expect(await db.team.findUnique({ where: { id: team.id } })).toMatchObject({
      leaderId: team.leaderId,
    });
    expect(
      await db.user.findUnique({ where: { id: remaining.id } }),
    ).toMatchObject({ teamId: team.id });
  });

  it('allows intentional deletion of a lone leader and their team together', async () => {
    const team = await createTeam('first');

    await db.$transaction([
      db.team.delete({ where: { id: team.id } }),
      db.user.delete({ where: { id: team.leaderId } }),
    ]);

    expect(await db.team.findUnique({ where: { id: team.id } })).toBeNull();
    expect(
      await db.user.findUnique({ where: { id: team.leaderId } }),
    ).toBeNull();
  });
});

async function createUser(name: string, teamId?: string) {
  const id = `${prefix}-${randomUUID()}`;
  return db.user.create({
    data: { id, name, email: `${id}@example.com`, teamId },
  });
}

async function createTeam(name: string) {
  const leader = await createUser(name);
  return db.$transaction(async (tx) => {
    const team = await tx.team.create({
      data: {
        name: `${prefix} ${name}`,
        leaderId: leader.id,
        inviteToken: randomUUID(),
      },
    });
    await tx.user.update({
      where: { id: leader.id },
      data: { teamId: team.id },
    });
    return team;
  });
}
