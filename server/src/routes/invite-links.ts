import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { db } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import { publicTeamSelect, serializePublicTeam } from '../lib/public-team.js';
import { createRateLimiter } from '../lib/rate-limit.js';
import { requireNoBody } from '../lib/require-no-body.js';
import { requireTeamUser } from '../lib/require-team-user.js';
import { idParams, noInput } from '../schemas/fields.js';
import { inviteLinkParams } from '../schemas/teams.js';
import { joinTeam, lockLeaderTeam } from '../services/team-membership.js';

export const inviteLinks = Router();

const limitInviteLinks = createRateLimiter();

inviteLinks.post(
  '/join/:token',
  limitInviteLinks,
  requireNoBody,
  async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const { token } = inviteLinkParams.parse(req.params);
    noInput.parse(req.query);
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
    const { id } = idParams.parse(req.params);
    noInput.parse(req.query);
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
