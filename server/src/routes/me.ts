import { Router, type Response } from 'express';
import type { Prisma } from '../generated/prisma/client.js';
import { auth, getRole, getSession } from '../lib/auth.js';
import { authenticateUser, type UserLocals } from '../lib/authenticate-user.js';
import { db } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import { publicTeamSelect, serializePublicTeam } from '../lib/public-team.js';
import { requireNoBody } from '../lib/require-no-body.js';
import { limitUserChanges } from '../lib/rate-limit.js';
import { noInput } from '../schemas/fields.js';
import { isProfileComplete, ownProfilePatch } from '../schemas/profile.js';
import { deleteAccount } from '../services/delete-account.js';

type PrivateUser = Prisma.UserGetPayload<{ select: typeof privateUserSelect }>;

export const me = Router();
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
  avatar: true,
  tshirtSize: true,
  allergies: true,
  phone: true,
  termsVersion: true,
  termsAcceptedAt: true,
  allergiesConsentAt: true,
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
  noInput.parse(req.query);
  if (
    req.body === undefined &&
    (Number(req.get('Content-Length')) > 0 || req.get('Transfer-Encoding'))
  ) {
    throw new AppError(400, 'validation_failed', 'The body must be JSON.');
  }
  noInput.optional().parse(req.body);

  const session = await getSession(req.headers.cookie);
  const user = session
    ? await db.user.findUnique({
        where: { id: session.user.id },
        select: privateUserSelect,
      })
    : null;

  return res.json(user ? serializeMe(user) : { user: null });
});

me.patch(
  '/me',
  authenticateUser,
  limitUserChanges,
  async (req, res: Response<unknown, UserLocals>) => {
    noInput.parse(req.query);
    const { allergiesConsent, ...profile } = ownProfilePatch.parse(req.body);
    const where = { id: res.locals.userId };
    const user = await db.$transaction(async (tx) => {
      if (Object.keys(profile).length > 0) {
        await tx.user.updateMany({
          where,
          data: {
            ...profile,
            ...(profile.termsVersion && { termsAcceptedAt: new Date() }),
            ...(profile.allergies === null && { allergiesConsentAt: null }),
          },
        });
      }
      if (allergiesConsent) {
        // The form sends the consent with every save; keep the time of the first.
        await tx.user.updateMany({
          where: { ...where, allergiesConsentAt: null },
          data: { allergiesConsentAt: new Date() },
        });
      }
      // Prisma's updateManyAndReturn cannot select the pending requests relation.
      return tx.user.findUnique({ where, select: privateUserSelect });
    });
    if (!user) {
      throw new AppError(
        401,
        'not_logged_in',
        'Sign in to update your profile.',
      );
    }
    return res.json(serializeMe(user));
  },
);

me.delete(
  '/me',
  authenticateUser,
  limitUserChanges,
  requireNoBody,
  async (req, res: Response<unknown, UserLocals>) => {
    noInput.parse(req.query);

    const { session } = res.locals;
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
  },
);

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
