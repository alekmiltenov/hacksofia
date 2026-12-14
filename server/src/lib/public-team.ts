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
  snapshotSha: true,
  snapshotAt: true,
  stack: true,
  openRoles: true,
  targetSize: true,
  mentor: {
    select: {
      id: true,
      name: true,
      company: true,
      expertiseBg: true,
      expertiseEn: true,
      contact: true,
      photoUrl: true,
    },
  },
  track: { select: { id: true, nameBg: true, nameEn: true } },
  members: { select: publicProfileSelect, orderBy: { id: 'asc' } },
} as const satisfies Prisma.TeamSelect;

export function serializePublicTeam(team: PublicTeam) {
  return {
    id: team.id,
    name: team.name,
    leaderId: team.leaderId,
    members: team.members.map(serializePublicProfile),
    mentor: team.mentor,
    track: team.track,
    stack: team.stack,
    openRoles: team.openRoles,
    targetSize: team.targetSize,
    project: {
      title: team.projectTitle,
      description: team.projectDescription,
      repoUrl: team.repoUrl,
      websiteUrl: team.websiteUrl,
      snapshotSha: team.snapshotSha,
      snapshotAt: team.snapshotAt?.toISOString() ?? null,
    },
  };
}

export function teamSnapshot(team: ReturnType<typeof serializePublicTeam>) {
  return {
    id: team.id,
    name: team.name,
    leaderId: team.leaderId,
    memberIds: team.members.map(({ id }) => id),
    trackId: team.track?.id ?? null,
    mentorId: team.mentor?.id ?? null,
    stack: team.stack,
    openRoles: team.openRoles,
    targetSize: team.targetSize,
    project: team.project,
  };
}
