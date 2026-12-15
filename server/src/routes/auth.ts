import { Router } from 'express';
import { auth, getSession } from '../lib/auth.js';
import { db } from '../lib/db.js';
import { requireNoBody } from '../lib/require-no-body.js';
import { requireSiteOrigin } from '../lib/require-site-origin.js';
import { noInput } from '../schemas/fields.js';

export const authRoutes = Router();

authRoutes.post('/auth/sign-out', requireNoBody, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  noInput.parse(req.query);

  const cookie = req.headers.cookie;
  if (!cookie) return res.json({ success: true });

  requireSiteOrigin(req, 'Sign out from the site origin.');

  const session = await getSession(cookie);
  if (session) {
    // Let database errors reach the API handler so logout can be retried.
    await db.session.deleteMany({ where: { id: session.session.id } });
  }

  const { name, attributes } = (await auth.$context).authCookies.sessionToken;
  return res
    .clearCookie(name, { ...attributes, sameSite: 'lax' })
    .json({ success: true });
});
