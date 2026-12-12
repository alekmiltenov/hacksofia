import { randomBytes } from 'node:crypto';
import {
  Router,
  type ErrorRequestHandler,
  type Request,
  type RequestHandler,
} from 'express';
import { z } from 'zod';
import { Prisma } from '../generated/prisma/client.js';
import { authOrigin, getSession } from '../lib/auth.js';
import { db } from '../lib/db.js';
import { sendTeamRemovalEmail } from '../lib/email.js';
import { AppError } from '../lib/errors.js';
import { logger } from '../lib/logger.js';
import { publicTeamSelect, serializePublicTeam } from '../lib/public-team.js';
import { requireNoBody } from '../lib/require-no-body.js';
import { isProfileComplete } from '../schemas/profile.js';
import {
  emptyTeamInput,
  teamLeaderWrite,
  teamMemberParams,
  teamParams,
  teamWrite,
} from '../schemas/teams.js';
import {
  deleteLoneLeaderTeam,
  lockLeaderTeam,
  lockTeam,
  removeMember,
  transferLeadership,
} from '../services/team-membership.js';

export const teams = Router();
const nameConflict = z.object({
  driverAdapterError: z.object({
    cause: z.object({
      constraint: z.object({ index: z.literal('Team_name_ci_key') }),
    }),
  }),
});

teams.get('/', requireNoBody, async (req, res) => {
  emptyTeamInput.parse(req.query);
  const teams = await db.team.findMany({
    select: publicTeamSelect,
    orderBy: { id: 'asc' },
  });
  return res.json({ teams: teams.map(serializePublicTeam) });
});

teams.get('/:id', requireNoBody, async (req, res) => {
  const { id } = teamParams.parse(req.params);
  emptyTeamInput.parse(req.query);
  const team = await db.team.findUnique({
    where: { id },
    select: publicTeamSelect,
  });
  if (!team) {
    throw new AppError(404, 'not_found', 'This team does not exist.');
  }
  return res.json({ team: serializePublicTeam(team) });
});

teams.post('/', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  emptyTeamInput.parse(req.params);
  emptyTeamInput.parse(req.query);
  const leaderId = await requireTeamUser(req);
  const { name } = teamWrite.parse(req.body);

  const team = await db.$transaction(async (tx) => {
    // Serialize team creation with other changes to this user's membership.
    await tx.$queryRaw`SELECT id FROM "user" WHERE id = ${leaderId} FOR UPDATE`;
    const user = await tx.user.findUnique({ where: { id: leaderId } });
    if (!user) {
      throw new AppError(401, 'not_logged_in', 'Sign in to manage your team.');
    }
    if (!isProfileComplete(user)) {
      throw new AppError(
        409,
        'profile_incomplete',
        'Complete your profile first.',
      );
    }
    if (user.teamId !== null) {
      throw new AppError(
        409,
        'already_in_team',
        'You already belong to a team.',
      );
    }
    const { id } = await tx.team.create({
      data: {
        name,
        leaderId,
        inviteToken: randomBytes(32).toString('base64url'),
      },
      select: { id: true },
    });
    await tx.user.update({
      where: { id: leaderId, teamId: null },
      data: { teamId: id },
    });
    return tx.team.findUniqueOrThrow({
      where: { id },
      select: publicTeamSelect,
    });
  });
  return res.status(201).json({ team: serializePublicTeam(team) });
});

teams.patch('/:id', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const { id } = teamParams.parse(req.params);
  emptyTeamInput.parse(req.query);
  const userId = await requireTeamUser(req);
  const { name } = teamWrite.parse(req.body);

  const team = await db.$transaction(async (tx) => {
    await lockLeaderTeam(tx, id, userId, 'rename the team');
    return tx.team.update({
      where: { id },
      data: { name },
      select: publicTeamSelect,
    });
  });
  return res.json({ team: serializePublicTeam(team) });
});

const removeTeamMembership: RequestHandler = async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const { id } = teamParams.parse(req.params);
  emptyTeamInput.parse(req.query);
  const userId = await requireTeamUser(req);

  await db.$transaction(async (tx) => {
    const team = await lockTeam(tx, id);
    if (!team) {
      throw new AppError(404, 'not_found', 'This team does not exist.');
    }
    if (req.method === 'DELETE') {
      if (team.leaderId !== userId) {
        throw new AppError(
          403,
          'forbidden',
          'Only the leader can delete the team.',
        );
      }
      await tx.team.delete({ where: { id } });
    } else if (team.leaderId === userId) {
      await deleteLoneLeaderTeam(tx, id);
    } else {
      const { count } = await tx.user.updateMany({
        where: { id: userId, teamId: id },
        data: { teamId: null },
      });
      if (count === 0) {
        throw new AppError(
          403,
          'forbidden',
          'Only members can leave the team.',
        );
      }
    }
  });
  return res.status(204).end();
};

teams.post('/:id/leave', requireNoBody, removeTeamMembership);
teams.delete('/:id', requireNoBody, removeTeamMembership);

teams.post('/:id/leader', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const { id } = teamParams.parse(req.params);
  emptyTeamInput.parse(req.query);
  const leaderId = await requireTeamUser(req);
  const { userId } = teamLeaderWrite.parse(req.body);
  const team = await transferLeadership(id, leaderId, userId);
  return res.json({ team: serializePublicTeam(team) });
});

teams.delete('/:id/members/:userId', requireNoBody, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const { id, userId } = teamMemberParams.parse(req.params);
  emptyTeamInput.parse(req.query);
  const leaderId = await requireTeamUser(req);
  const { email, locale, teamName } = await removeMember(id, leaderId, userId);

  await sendTeamRemovalEmail(email, teamName, locale).catch(() => {
    logger.warn({ teamId: id }, 'Could not send team removal email');
  });
  return res.status(204).end();
});

const handleTeamError: ErrorRequestHandler = (
  error: unknown,
  req,
  _res,
  next,
) => {
  if (error instanceof URIError && 'status' in error && error.status === 400) {
    if (req.path.split('/')[2]?.toLowerCase() === 'members') {
      return next(
        new AppError(
          400,
          'validation_failed',
          'A path parameter cannot be decoded.',
        ),
      );
    }
    return next(
      new AppError(400, 'validation_failed', 'The team ID is invalid.', {
        id: 'invalid',
      }),
    );
  }
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002' &&
    nameConflict.safeParse(error.meta).success
  ) {
    return next(
      new AppError(409, 'team_name_taken', 'This team name is already in use.'),
    );
  }
  return next(error);
};

teams.use(handleTeamError);

async function requireTeamUser(req: Request) {
  const session = await getSession(req.headers.cookie);
  if (!session) {
    throw new AppError(401, 'not_logged_in', 'Sign in to manage your team.');
  }
  if (req.get('Origin') !== authOrigin) {
    throw new AppError(
      403,
      'forbidden',
      'Manage your team from the site origin.',
    );
  }
  return session.user.id;
}
