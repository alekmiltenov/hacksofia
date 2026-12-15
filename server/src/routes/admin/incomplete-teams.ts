import { Router } from 'express';
import type { Prisma } from '../../generated/prisma/client.js';
import { isMasterAdminEmail } from '../../lib/auth.js';
import { db } from '../../lib/db.js';
import { requireNoBody } from '../../lib/require-no-body.js';
import { emptyTeamInput } from '../../schemas/teams.js';

export const adminIncompleteTeams = Router();

adminIncompleteTeams.get('/', requireNoBody, async (req, res) => {
  emptyTeamInput.parse(req.query);
  const { teams, teamlessParticipants } = await db.$transaction(
    async (tx) => {
      const teams = await getIncompleteTeams(tx);
      const teamlessUsers = await tx.user.findMany({
        where: { teamId: null, role: 'participant' },
        orderBy: { id: 'asc' },
        select: {
          id: true,
          name: true,
          email: true,
          emailVerified: true,
          school: true,
          grade: true,
          skills: true,
        },
      });
      const teamlessParticipants = teamlessUsers.flatMap(
        ({ emailVerified, ...participant }) =>
          emailVerified && isMasterAdminEmail(participant.email)
            ? []
            : [participant],
      );
      return { teams, teamlessParticipants };
    },
    { isolationLevel: 'RepeatableRead' },
  );
  return res.json({ teams, teamlessParticipants });
});

async function getIncompleteTeams(tx: Prisma.TransactionClient) {
  const teams = await tx.team.findMany({
    orderBy: { id: 'asc' },
    select: {
      id: true,
      name: true,
      projectTitle: true,
      projectDescription: true,
      repoUrl: true,
      members: {
        orderBy: { id: 'asc' },
        select: { id: true, name: true, email: true },
      },
    },
  });

  return teams
    .map(({ id, name, members, projectTitle, projectDescription, repoUrl }) => {
      const reasons: string[] = [];
      if (members.length === 1) reasons.push('one_member');
      if (!projectTitle) reasons.push('missing_project_title');
      if (!projectDescription) reasons.push('missing_project_description');
      if (!repoUrl) reasons.push('missing_repo_url');
      return { id, name, members, reasons };
    })
    .filter(({ reasons }) => reasons.length > 0);
}
