import { randomBytes } from 'node:crypto';
import { Router, type ErrorRequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { db } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import { publicTeamSelect, serializePublicTeam } from '../lib/public-team.js';
import { requireNoBody } from '../lib/require-no-body.js';
import { requireTeamUser } from '../lib/require-team-user.js';
import {
  emptyTeamInput,
  inviteLinkParams,
  teamParams,
} from '../schemas/teams.js';
import { joinTeam, lockLeaderTeam } from '../services/team-membership.js';

export const inviteLinks = Router();

const limitInviteLinks = rateLimit({
  windowMs: 60 * 1000,
  limit: 600,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next(new AppError(429, 'too_many_requests', 'Try again later.'));
  },
});

inviteLinks.post(
  '/join/:token',
  limitInviteLinks,
  requireNoBody,
  async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const { token } = inviteLinkParams.parse(req.params);
    emptyTeamInput.parse(req.query);
    const userId = await requireTeamUser(req);

    const team = await db.$transaction(async (tx) => {
      const target = await tx.team.findUnique({
        where: { inviteToken: token },
        select: { id: true },
      });
      if (!target) {
        throw new AppError(
          404,
          'not_found',
          'This invite link does not exist.',
        );
      }
      await joinTeam(tx, target.id, userId, token);
      return tx.team.findUniqueOrThrow({
        where: { id: target.id },
        select: publicTeamSelect,
      });
    });
    return res.json({ team: serializePublicTeam(team) });
  },
);

inviteLinks.post(
  '/teams/:id/invite-link/reset',
  limitInviteLinks,
  requireNoBody,
  async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const { id } = teamParams.parse(req.params);
    emptyTeamInput.parse(req.query);
    const leaderId = await requireTeamUser(req);
    const invite = await db.$transaction(async (tx) => {
      await lockLeaderTeam(tx, id, leaderId, 'reset the invite link');
      return tx.team.update({
        where: { id },
        data: { inviteToken: randomBytes(32).toString('base64url') },
        select: { inviteToken: true },
      });
    });
    return res.json(invite);
  },
);

const handleInviteLinkError: ErrorRequestHandler = (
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

inviteLinks.use(handleInviteLinkError);
