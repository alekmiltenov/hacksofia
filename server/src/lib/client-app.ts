import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import express, { Router } from 'express';
import { settingsDefaults } from '../schemas/settings.js';
import { db } from './db.js';
import { addHomePageText } from './home-page.js';
import { logger } from './logger.js';
import { createRateLimiter } from './rate-limit.js';

export function serveClient(dist: string) {
  const router = Router();
  // Backend-only development and tests run without a built frontend.
  if (!existsSync(join(dist, 'index.html'))) {
    return router;
  }
  const page = readFileSync(join(dist, 'index.html'), 'utf8');
  // This only guards the disk and database reads behind a page. At the venue about 500
  // people share one address and open several pages each, so the limit is far above that.
  const limitPages = createRateLimiter({ limit: 6000 });

  router.get(['/', '/bg'], limitPages, async (req, res) => {
    res.set('Cache-Control', 'no-cache');
    const isBulgarian = req.path !== '/';
    // /bg/ and /BG: the site and search engines know one address for a page
    if (isBulgarian && req.path !== '/bg') {
      return res.redirect(301, `/bg${req.url.slice(req.path.length)}`);
    }
    const language = isBulgarian ? 'bg' : 'en';
    try {
      const settings = await db.settings.findUnique({ where: { id: 1 } });
      res.send(addHomePageText(page, language, settings ?? settingsDefaults));
    } catch (err) {
      // The site itself still opens without the database.
      logger.error({ err }, 'Could not read the settings for the home page');
      res.send(page);
    }
  });

  // Vite puts a content hash in these names, so a URL's content never changes.
  router.use(
    '/assets',
    express.static(join(dist, 'assets'), {
      immutable: true,
      maxAge: '1y',
      redirect: false,
    }),
  );
  router.use(
    express.static(dist, {
      redirect: false,
      setHeaders(res, path) {
        if (path.endsWith('.html')) {
          res.setHeader('Cache-Control', 'no-cache');
        }
        // Mail programs show the emails' logo and other sites the picture of a
        // shared link, so other origins must be able to load them.
        if (
          path === join(dist, 'email-logo.png') ||
          path === join(dist, 'og-image.png')
        ) {
          res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        }
      },
    }),
  );
  router.get(/.*/, limitPages, (req, res, next) => {
    // A missing asset stays a 404, so an old tab never gets HTML as a script.
    if (req.path.startsWith('/assets/') || !req.accepts('html')) {
      // During a deploy the old server is asked for the new build's files. Without
      // this, Cloudflare tells the browser to keep the 404 for hours.
      res.set('Cache-Control', 'no-store');
      return next();
    }
    // A page is always sent whole: an impossible Range would be an error here.
    res
      .set('Cache-Control', 'no-cache')
      .sendFile('index.html', { root: dist, acceptRanges: false });
  });
  return router;
}
