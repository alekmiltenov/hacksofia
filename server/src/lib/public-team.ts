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
  projectTitle: true,
  projectDescription: true,
  repoUrl: true,
  websiteUrl: true,
  track: { select: { id: true, nameBg: true, nameEn: true } },
  members: { select: publicProfileSelect, orderBy: { id: 'asc' } },
} as const satisfies Prisma.TeamSelect;

export function serializePublicTeam(team: PublicTeam) {
  return {
    id: team.id,
    name: team.name,
    leaderId: team.leaderId,
    members: team.members.map(serializePublicProfile),
    mentor: null,
    track: team.track,
    project: {
      title: team.projectTitle,
      description: team.projectDescription,
      repoUrl: team.repoUrl,
      websiteUrl: team.websiteUrl,
    },
  };
}
