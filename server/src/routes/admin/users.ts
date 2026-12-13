import { Router } from 'express';
import { getRole } from '../../lib/auth.js';
import { db } from '../../lib/db.js';
import { requireNoBody } from '../../lib/require-no-body.js';
import { adminUsersQuery } from '../../schemas/admin-users.js';
import { isProfileComplete } from '../../schemas/profile.js';

export const adminUsers = Router();

adminUsers.get('/', requireNoBody, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  adminUsersQuery.parse(req.query);
  const users = await db.user.findMany({
    select: {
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
      teamId: true,
      team: { select: { name: true } },
      createdAt: true,
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });

  return res.json({
    users: users.map(({ emailVerified, team, ...user }) => ({
      ...user,
      role: getRole({ email: user.email, emailVerified, role: user.role }),
      teamName: team?.name ?? null,
      isProfileComplete: isProfileComplete(user),
    })),
  });
});
