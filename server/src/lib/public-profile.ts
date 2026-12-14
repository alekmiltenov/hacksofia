import type { Prisma } from '../generated/prisma/client.js';

type PublicProfileUser = Prisma.UserGetPayload<{
  select: typeof publicProfileSelect;
}>;

export const publicProfileSelect = {
  id: true,
  name: true,
  school: true,
  grade: true,
  skills: true,
  github: true,
  bio: true,
  avatar: true,
  teamId: true,
} as const satisfies Prisma.UserSelect;

export function serializePublicProfile(user: PublicProfileUser) {
  return {
    id: user.id,
    name: user.name,
    school: user.school,
    grade: user.grade,
    skills: user.skills,
    github: user.github,
    bio: user.bio,
    avatar: user.avatar,
    lookingForTeam: user.teamId === null,
  };
}
