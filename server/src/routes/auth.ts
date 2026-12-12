import { Router } from 'express';
import { z } from 'zod';
import { auth, authOrigin, getSession } from '../lib/auth.js';
import { db } from '../lib/db.js';
import { AppError } from '../lib/errors.js';

export const authRoutes = Router();
const empty = z.strictObject({});

authRoutes.post('/auth/sign-out', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  empty.parse(req.query);
  if (
    req.body === undefined &&
    (Number(req.get('Content-Length')) > 0 || req.get('Transfer-Encoding'))
  ) {
    throw new AppError(400, 'validation_failed', 'The body must be JSON.');
  }
  empty.optional().parse(req.body);

  const cookie = req.headers.cookie;
  if (!cookie) return res.json({ success: true });

  if (req.get('Origin') !== authOrigin) {
    throw new AppError(403, 'forbidden', 'Sign out from the site origin.');
  }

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
