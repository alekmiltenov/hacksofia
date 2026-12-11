import { Router } from 'express';
import { z } from 'zod';
import { getRole, getSession } from '../lib/auth.js';
import { db } from '../lib/db.js';

export const me = Router();
const empty = z.strictObject({});

me.get('/me', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  empty.parse(req.query);
  empty.optional().parse(req.body);

  const session = await getSession(req.headers.cookie);
  const user = session
    ? await db.user.findUnique({
        where: { id: session.user.id },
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
        },
      })
    : null;

  if (!user) return res.json({ user: null });

  const { emailVerified, ...profile } = user;
  return res.json({
    user: {
      ...profile,
      role: getRole({
        email: profile.email,
        emailVerified,
        role: profile.role,
      }),
    },
    team: null,
    joinRequests: [],
    invitations: [],
  });
});
