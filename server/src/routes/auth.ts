import { Router } from 'express';
import { auth, getSession } from '../lib/auth.js';
import { db } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import { requireSiteOrigin } from '../lib/require-site-origin.js';
import { noInput } from '../schemas/fields.js';

export const authRoutes = Router();

authRoutes.post('/auth/sign-out', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  noInput.parse(req.query);
  if (
    req.body === undefined &&
    (Number(req.get('Content-Length')) > 0 || req.get('Transfer-Encoding'))
  ) {
    throw new AppError(400, 'validation_failed', 'The body must be JSON.');
  }
  noInput.optional().parse(req.body);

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
