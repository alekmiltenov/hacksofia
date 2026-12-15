import { Router } from 'express';
import { isGoogleSignInEnabled } from '../lib/auth.js';
import { db } from '../lib/db.js';
import { requireNoBody } from '../lib/require-no-body.js';
import { noInput } from '../schemas/fields.js';
import { TERMS_VERSION } from '../schemas/profile.js';
import { settingsDefaults } from '../schemas/settings.js';

export const settings = Router();

settings.get('/', requireNoBody, async (req, res) => {
  noInput.parse(req.query);
  const row = await db.settings.findUnique({
    where: { id: 1 },
    omit: { id: true },
  });
  const eventSettings = row ?? settingsDefaults;
  return res.json({
    settings: {
      ...eventSettings,
      themeBg: eventSettings.themeRevealed ? eventSettings.themeBg : null,
      themeEn: eventSettings.themeRevealed ? eventSettings.themeEn : null,
      // An empty banner means no banner.
      bannerBg: eventSettings.bannerBg || null,
      bannerEn: eventSettings.bannerEn || null,
      isGoogleSignInEnabled,
      termsVersion: TERMS_VERSION,
    },
  });
});
