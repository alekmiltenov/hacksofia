import { Router, type RequestHandler, type Response } from 'express';
import type { Locale } from '../generated/prisma/client.js';
import { getSession } from '../lib/auth.js';
import { db } from '../lib/db.js';
import {
  sendInvitationAnsweredEmail,
  sendInvitationReceivedEmail,
} from '../lib/email.js';
import { AppError } from '../lib/errors.js';
import { logger } from '../lib/logger.js';
import {
  publicProfileSelect,
  serializePublicProfile,
} from '../lib/public-profile.js';
import { publicTeamSelect, serializePublicTeam } from '../lib/public-team.js';
import { createRateLimiter } from '../lib/rate-limit.js';
import { requireNoBody } from '../lib/require-no-body.js';
import {
  authenticateTeamUser,
  requireTeamUser,
  type TeamUserLocals,
} from '../lib/require-team-user.js';
import { invitationParams, invitationWrite } from '../schemas/invitations.js';
import { emptyTeamInput, teamParams } from '../schemas/teams.js';
import { lockPendingInvitation } from '../services/invitations.js';
import { joinTeam, lockLeaderTeam } from '../services/team-membership.js';

export const invitations = Router();

const limitInvitations = createRateLimiter();
const limitInvitationsPerUser = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  keyGenerator: (_req, res) => res.locals.userId as string,
});

invitations.post(
  '/teams/:id/invitations',
  limitInvitations,
  authenticateTeamUser,
  limitInvitationsPerUser,
  async (req, res: Response<unknown, TeamUserLocals>) => {
    const { id } = teamParams.parse(req.params);
    emptyTeamInput.parse(req.query);
    const { userId: leaderId } = res.locals;
    const { userId } = invitationWrite.parse(req.body);

    const { invitation, invitee, teamName } = await db.$transaction(
      async (tx) => {
        const team = await lockLeaderTeam(tx, id, leaderId, 'invite people');
        // Same lock as joinTeam: a concurrent join either fails this check or cancels this invitation.
        const [invitee] = await tx.$queryRaw<
          { teamId: string | null; email: string; locale: Locale }[]
        >`SELECT "teamId", email, locale FROM "user" WHERE id = ${userId} FOR UPDATE`;
        if (!invitee) {
          throw new AppError(404, 'not_found', 'This user does not exist.');
        }
        if (invitee.teamId !== null) {
          throw new AppError(
            409,
            'already_in_team',
            'This user already belongs to a team.',
          );
        }
        // The team lock serializes invitations, so no unique index is needed.
        const pending = await tx.invitation.findFirst({
          where: { teamId: id, userId, status: 'pending' },
          select: { id: true },
        });
        if (pending) {
          throw new AppError(
            409,
            'invitation_already_pending',
            'Your team already invited this user.',
          );
        }
        const invitation = await tx.invitation.create({
          data: { teamId: id, userId },
          select: {
            id: true,
            teamId: true,
            userId: true,
            status: true,
            createdAt: true,
          },
        });
        return { invitation, invitee, teamName: team.name };
      },
    );

    await sendInvitationReceivedEmail(
      invitee.email,
      teamName,
      invitee.locale,
    ).catch(() => {
      logger.warn({ teamId: id }, 'Could not send invitation email');
    });
    return res.status(201).json({ invitation });
  },
);

invitations.get('/teams/:id/invitations', requireNoBody, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const { id } = teamParams.parse(req.params);
  emptyTeamInput.parse(req.query);
  const session = await getSession(req.headers.cookie);
  if (!session)
    throw new AppError(401, 'not_logged_in', 'Sign in to view invitations.');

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
          'Only the leader can view invitations.',
        );
      }
      return tx.invitation.findMany({
        where: { teamId: id, status: 'pending' },
        select: {
          id: true,
          createdAt: true,
          user: { select: publicProfileSelect },
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });
    },
    { isolationLevel: 'RepeatableRead' },
  );
  return res.json({
    invitations: pending.map(({ user, ...invitation }) => ({
      ...invitation,
      user: serializePublicProfile(user),
    })),
  });
});

const answerInvitation =
  (isAccepted: boolean): RequestHandler =>
  async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const { id } = invitationParams.parse(req.params);
    emptyTeamInput.parse(req.query);
    const userId = await requireTeamUser(req);

    const { team, leader, name } = await db.$transaction(async (tx) => {
      const { team, name } = await lockPendingInvitation(
        tx,
        id,
        userId,
        'invitee',
      );
      if (isAccepted) {
        // This also cancels every pending invitation of the invitee, including this one.
        await joinTeam(tx, team.id, userId);
      }
      await tx.invitation.update({
        where: { id },
        data: { status: isAccepted ? 'accepted' : 'declined' },
      });
      return {
        team: await tx.team.findUniqueOrThrow({
          where: { id: team.id },
          select: publicTeamSelect,
        }),
        leader: await tx.user.findUniqueOrThrow({
          where: { id: team.leaderId },
          select: { email: true, locale: true },
        }),
        name,
      };
    });

    await sendInvitationAnsweredEmail(
      leader.email,
      name,
      team,
      isAccepted,
      leader.locale,
    ).catch(() => {
      logger.warn({ teamId: team.id }, 'Could not send invitation answer');
    });
    if (isAccepted) {
      return res.json({ team: serializePublicTeam(team) });
    }
    return res.status(204).end();
  };

invitations.post(
  '/invitations/:id/accept',
  limitInvitations,
  requireNoBody,
  answerInvitation(true),
);
invitations.post(
  '/invitations/:id/decline',
  limitInvitations,
  requireNoBody,
  answerInvitation(false),
);

invitations.post(
  '/invitations/:id/cancel',
  limitInvitations,
  requireNoBody,
  async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const { id } = invitationParams.parse(req.params);
    emptyTeamInput.parse(req.query);
    const leaderId = await requireTeamUser(req);

    await db.$transaction(async (tx) => {
      await lockPendingInvitation(tx, id, leaderId, 'leader');
      await tx.invitation.update({
        where: { id },
        data: { status: 'cancelled' },
      });
    });
    return res.status(204).end();
  },
);
