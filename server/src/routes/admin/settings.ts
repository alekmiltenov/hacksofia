import { Router } from 'express';
import { db } from '../../lib/db.js';
import { requireNoBody } from '../../lib/require-no-body.js';
import { settingsDefaults, settingsQuery } from '../../schemas/settings.js';

export const adminSettings = Router();

adminSettings.get('/', requireNoBody, async (req, res) => {
  settingsQuery.parse(req.query);
  const row = await db.settings.findUnique({
    where: { id: 1 },
    omit: { id: true },
  });
  return res.json({ settings: row ?? settingsDefaults });
});
