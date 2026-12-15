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
  snapshotRepoUrl: true,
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

// Visitors must not see a mentor the organizers hid. Members and admins use publicTeamSelect, which keeps it.
export const visitorTeamSelect = {
  ...publicTeamSelect,
  mentor: { ...publicTeamSelect.mentor, where: { isVisible: true } },
} as const satisfies Prisma.TeamSelect;

export function serializePublicTeam(team: PublicTeam) {
  // A snapshot belongs to the repo it was taken from.
  const hasSnapshot = team.snapshotRepoUrl === team.repoUrl;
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
      snapshotSha: hasSnapshot ? team.snapshotSha : null,
      snapshotAt: hasSnapshot ? (team.snapshotAt?.toISOString() ?? null) : null,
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
