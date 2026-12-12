import type { Prisma } from '../generated/prisma/client.js';
import {
  publicProfileSelect,
  serializePublicProfile,
} from './public-profile.js';

type PublicTeam = Prisma.TeamGetPayload<{ select: typeof publicTeamSelect }>;

export const publicTeamSelect = {
  id: true,
  name: true,
  leaderId: true,
  members: { select: publicProfileSelect, orderBy: { id: 'asc' } },
} as const satisfies Prisma.TeamSelect;

export function serializePublicTeam(team: PublicTeam) {
  return {
    id: team.id,
    name: team.name,
    leaderId: team.leaderId,
    members: team.members.map(serializePublicProfile),
    mentor: null,
    project: null,
  };
}
