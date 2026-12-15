import { existsSync } from 'node:fs';
import { join } from 'node:path';
import express, { Router } from 'express';
import { createRateLimiter } from './rate-limit.js';

export function serveClient(dist: string) {
  const router = Router();
  // Backend-only development and tests run without a built frontend.
  if (!existsSync(join(dist, 'index.html'))) {
    return router;
  }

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
      },
    }),
  );
  router.get(/.*/, createRateLimiter(), (req, res, next) => {
    // A missing asset stays a 404, so an old tab never gets HTML as a script.
    if (req.path.startsWith('/assets/') || !req.accepts('html')) {
      // During a deploy the old server is asked for the new build's files. Without
      // this, Cloudflare tells the browser to keep the 404 for hours.
      res.set('Cache-Control', 'no-store');
      return next();
    }
    res.set('Cache-Control', 'no-cache').sendFile('index.html', { root: dist });
  });
  return router;
}
