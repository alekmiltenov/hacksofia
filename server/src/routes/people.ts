import { Router } from 'express';
import { getRole } from '../lib/roles.js';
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
  peopleQuery.parse(req.query);
  const users = await db.user.findMany({
    where: { teamId: null },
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
  const listed = users.filter(
    (user) => getRole(user) === 'participant' && isProfileComplete(user),
  );
  return res.json({ people: listed.map(serializePublicProfile) });
});

people.get('/:id', requireNoBody, async (req, res) => {
  const { id } = idParams.parse(req.params);
  noInput.parse(req.query);
  const user = await db.user.findUnique({
    where: { id },
    // The private fields only decide the role; the serializer drops them.
    select: {
      ...publicProfileSelect,
      email: true,
      emailVerified: true,
      role: true,
    },
  });
  if (!user) {
    throw new AppError(404, 'not_found', 'This profile does not exist.');
  }
  const person = serializePublicProfile(user);
  // Admins aren't participants, so an admin without a team isn't looking for one
  if (getRole(user) !== 'participant') person.lookingForTeam = false;
  return res.json({ person });
});
