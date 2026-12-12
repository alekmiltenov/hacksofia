import { Router, type ErrorRequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { getSession } from '../lib/auth.js';
import { db } from '../lib/db.js';
import { sendJoinRequestEmail } from '../lib/email.js';
import { AppError } from '../lib/errors.js';
import { logger } from '../lib/logger.js';
import {
  publicProfileSelect,
  serializePublicProfile,
} from '../lib/public-profile.js';
import { requireNoBody } from '../lib/require-no-body.js';
import { requireTeamUser } from '../lib/require-team-user.js';
import { emptyTeamInput, teamParams } from '../schemas/teams.js';
import {
  createJoinRequest,
  resolveJoinRequest,
  joinRequestSelect,
} from '../services/join-requests.js';
import { lockLeaderTeam } from '../services/team-membership.js';

export const joinRequests = Router();
const limitJoinRequests = rateLimit({
  windowMs: 60 * 1000,
  limit: 600,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next(new AppError(429, 'too_many_requests', 'Try again later.'));
  },
});

joinRequests.post(
  '/teams/:id/join-requests',
  limitJoinRequests,
  requireNoBody,
  async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const { id } = teamParams.parse(req.params);
    emptyTeamInput.parse(req.query);
    const userId = await requireTeamUser(req);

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

    const pending = await db.$transaction(async (tx) => {
      await lockLeaderTeam(tx, id, session.user.id, 'view join requests');
      return tx.joinRequest.findMany({
        where: { teamId: id, status: 'pending' },
        select: { ...joinRequestSelect, user: { select: publicProfileSelect } },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });
    });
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

const handleJoinRequestError: ErrorRequestHandler = (
  error: unknown,
  _req,
  _res,
  next,
) => {
  if (error instanceof URIError && 'status' in error && error.status === 400) {
    return next(
      new AppError(
        400,
        'validation_failed',
        'A path parameter cannot be decoded.',
      ),
    );
  }
  return next(error);
};

joinRequests.use(handleJoinRequestError);
