import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '../generated/prisma/client.js';
import { auth, authOrigin, getRole, getSession } from '../lib/auth.js';
import { db } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import { publicTeamSelect, serializePublicTeam } from '../lib/public-team.js';
import { isProfileComplete, profilePatch } from '../schemas/profile.js';
import { deleteAccount } from '../services/delete-account.js';

type PrivateUser = Prisma.UserGetPayload<{ select: typeof privateUserSelect }>;

export const me = Router();
const empty = z.strictObject({});
const privateUserSelect = {
  id: true,
  name: true,
  email: true,
  emailVerified: true,
  school: true,
  grade: true,
  skills: true,
  github: true,
  bio: true,
  tshirtSize: true,
  allergies: true,
  phone: true,
  locale: true,
  role: true,
  team: { select: { ...publicTeamSelect, inviteToken: true } },
  invitations: {
    where: { status: 'pending' },
    select: {
      id: true,
      createdAt: true,
      team: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: 'asc' },
  },
  joinRequests: {
    where: { status: 'pending' },
    select: {
      id: true,
      createdAt: true,
      team: { select: { id: true, name: true } },
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  },
} satisfies Prisma.UserSelect;

me.get('/me', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  empty.parse(req.query);
  if (
    req.body === undefined &&
    (Number(req.get('Content-Length')) > 0 || req.get('Transfer-Encoding'))
  ) {
    throw new AppError(400, 'validation_failed', 'The body must be JSON.');
  }
  empty.optional().parse(req.body);

  const session = await getSession(req.headers.cookie);
  const user = session
    ? await db.user.findUnique({
        where: { id: session.user.id },
        select: privateUserSelect,
      })
    : null;

  return res.json(user ? serializeMe(user) : { user: null });
});

me.patch('/me', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const session = await getSession(req.headers.cookie);
  if (!session) {
    throw new AppError(401, 'not_logged_in', 'Sign in to update your profile.');
  }
  if (req.get('Origin') !== authOrigin) {
    throw new AppError(
      403,
      'forbidden',
      'Update your profile from the site origin.',
    );
  }

  empty.parse(req.query);
  const profile = profilePatch.parse(req.body);
  const userQuery = {
    where: { id: session.user.id },
    select: privateUserSelect,
  };
  // Prisma's updateManyAndReturn cannot select the pending requests relation.
  const user =
    Object.keys(profile).length === 0
      ? await db.user.findUnique(userQuery)
      : (
          await db.$transaction([
            db.user.updateMany({ where: userQuery.where, data: profile }),
            db.user.findUnique(userQuery),
          ])
        )[1];
  if (!user) {
    throw new AppError(401, 'not_logged_in', 'Sign in to update your profile.');
  }
  return res.json(serializeMe(user));
});

me.delete('/me', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  empty.parse(req.query);
  if (
    req.body !== undefined ||
    Number(req.get('Content-Length')) > 0 ||
    req.get('Transfer-Encoding')
  ) {
    throw new AppError(
      400,
      'validation_failed',
      'Account deletion takes no body.',
    );
  }

  const session = await getSession(req.headers.cookie);
  if (!session) {
    throw new AppError(401, 'not_logged_in', 'Sign in to delete your account.');
  }
  if (req.get('Origin') !== authOrigin) {
    throw new AppError(
      403,
      'forbidden',
      'Delete your account from the site origin.',
    );
  }

  const { name, attributes } = (await auth.$context).authCookies.sessionToken;
  await deleteAccount({
    userId: session.user.id,
    sessionId: session.session.id,
    email: session.user.email,
  });
  return res
    .clearCookie(name, { ...attributes, sameSite: 'lax' })
    .status(204)
    .end();
});

function serializeMe(user: PrivateUser) {
  const { emailVerified, team, joinRequests, invitations, ...profile } = user;
  return {
    user: {
      ...profile,
      role: getRole({
        email: profile.email,
        emailVerified,
        role: profile.role,
      }),
      isProfileComplete: isProfileComplete(user),
    },
    team: team
      ? { ...serializePublicTeam(team), inviteToken: team.inviteToken }
      : null,
    joinRequests,
    invitations,
  };
}
