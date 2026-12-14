import { Router, type Response } from 'express';
import { getSession } from '../lib/auth.js';
import { db } from '../lib/db.js';
import { sendJoinRequestEmail } from '../lib/email.js';
import { AppError } from '../lib/errors.js';
import { logger } from '../lib/logger.js';
import {
  publicProfileSelect,
  serializePublicProfile,
} from '../lib/public-profile.js';
import { createRateLimiter } from '../lib/rate-limit.js';
import { requireNoBody } from '../lib/require-no-body.js';
import {
  authenticateTeamUser,
  requireTeamUser,
  type TeamUserLocals,
} from '../lib/require-team-user.js';
import { emptyTeamInput, teamParams } from '../schemas/teams.js';
import {
  createJoinRequest,
  resolveJoinRequest,
  joinRequestSelect,
} from '../services/join-requests.js';

export const joinRequests = Router();
const limitJoinRequests = createRateLimiter();
const limitJoinRequestsPerUser = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  keyGenerator: (_req, res) => res.locals.userId as string,
});

joinRequests.post(
  '/teams/:id/join-requests',
  limitJoinRequests,
  requireNoBody,
  authenticateTeamUser,
  limitJoinRequestsPerUser,
  async (req, res: Response<unknown, TeamUserLocals>) => {
    const { id } = teamParams.parse(req.params);
    emptyTeamInput.parse(req.query);
    const { userId } = res.locals;

    const { joinRequest, leader, teamName } = await createJoinRequest(
      id,
      userId,
    );

    await sendJoinRequestEmail(
      leader.email,
      leader.locale,
      teamName,
      'pending',
    ).catch(() => {
      logger.warn(
        { joinRequestId: joinRequest.id },
        'Could not send join request email',
      );
    });
    return res.status(201).json({ joinRequest });
  },
);

joinRequests.get(
  '/teams/:id/join-requests',
  requireNoBody,
  async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const { id } = teamParams.parse(req.params);
    emptyTeamInput.parse(req.query);
    const session = await getSession(req.headers.cookie);
    if (!session)
      throw new AppError(
        401,
        'not_logged_in',
        'Sign in to view join requests.',
      );

    const pending = await db.$transaction(
      async (tx) => {
        const team = await tx.team.findUnique({
          where: { id },
          select: { leaderId: true },
        });
        if (!team) {
          throw new AppError(404, 'not_found', 'This team does not exist.');
        }
        if (team.leaderId !== session.user.id) {
          throw new AppError(
            403,
            'forbidden',
            'Only the leader can view join requests.',
          );
        }
        return tx.joinRequest.findMany({
          where: { teamId: id, status: 'pending' },
          select: {
            ...joinRequestSelect,
            user: { select: publicProfileSelect },
          },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        });
      },
      { isolationLevel: 'RepeatableRead' },
    );
    return res.json({
      joinRequests: pending.map(({ user, ...joinRequest }) => ({
        ...joinRequest,
        user: serializePublicProfile(user),
      })),
    });
  },
);

for (const [action, status] of [
  ['accept', 'accepted'],
  ['decline', 'declined'],
  ['cancel', 'cancelled'],
] as const) {
  joinRequests.post(
    `/join-requests/:id/${action}`,
    limitJoinRequests,
    requireNoBody,
    async (req, res) => {
      res.set('Cache-Control', 'no-store');
      const { id } = teamParams.parse(req.params);
      emptyTeamInput.parse(req.query);
      const userId = await requireTeamUser(req);

      const notification = await resolveJoinRequest(id, userId, status);

      if (notification) {
        const { email, locale, teamName, status } = notification;
        await sendJoinRequestEmail(email, locale, teamName, status).catch(
          () => {
            logger.warn(
              { joinRequestId: id },
              'Could not send join request email',
            );
          },
        );
      }
      return res.status(204).end();
    },
  );
}
