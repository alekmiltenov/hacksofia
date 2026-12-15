import { Router } from 'express';
import { getRole } from '../lib/auth.js';
import { db } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import {
  publicProfileSelect,
  serializePublicProfile,
} from '../lib/public-profile.js';
import { requireNoBody } from '../lib/require-no-body.js';
import { idParams, noInput } from '../schemas/fields.js';
import { peopleQuery } from '../schemas/people.js';
import { isProfileComplete } from '../schemas/profile.js';

export const people = Router();

people.get('/', requireNoBody, async (req, res) => {
  const { lookingForTeam } = peopleQuery.parse(req.query);
  const users = await db.user.findMany({
    where: lookingForTeam ? { teamId: null } : {},
    // The private fields only decide who can join; the serializer drops them.
    select: {
      ...publicProfileSelect,
      email: true,
      emailVerified: true,
      role: true,
      tshirtSize: true,
      phone: true,
      termsVersion: true,
    },
    orderBy: { id: 'asc' },
  });
  const listed = lookingForTeam
    ? users.filter(
        (user) => getRole(user) === 'participant' && isProfileComplete(user),
      )
    : users;
  return res.json({ people: listed.map(serializePublicProfile) });
});

people.get('/:id', requireNoBody, async (req, res) => {
  const { id } = idParams.parse(req.params);
  noInput.parse(req.query);
  const user = await db.user.findUnique({
    where: { id },
    select: publicProfileSelect,
  });
  if (!user) {
    throw new AppError(404, 'not_found', 'This profile does not exist.');
  }
  return res.json({ person: serializePublicProfile(user) });
});
