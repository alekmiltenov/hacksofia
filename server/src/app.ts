import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import { serveClient } from './lib/client-app.js';
import { AppError, handleError } from './lib/errors.js';
import { admin } from './routes/admin.js';
import { authRoutes } from './routes/auth.js';
import { emailSignIn } from './routes/email-sign-in.js';
import { googleSignIn } from './routes/google-sign-in.js';
import { health } from './routes/health.js';
import { invitations } from './routes/invitations.js';
import { inviteLinks } from './routes/invite-links.js';
import { joinRequests } from './routes/join-requests.js';
import { judges } from './routes/judges.js';
import { leaderboard } from './routes/leaderboard.js';
import { me } from './routes/me.js';
import { mentors } from './routes/mentors.js';
import { people } from './routes/people.js';
import { settings } from './routes/settings.js';
import { sponsors } from './routes/sponsors.js';
import { teams } from './routes/teams.js';
import { tracks } from './routes/tracks.js';
import { visits } from './routes/visits.js';

// Case-insensitive, like the router that serves them.
const NOINDEX_PATHS =
  /^\/(api|hackers|teams|account|admin|join|sign-in)(\/|$)/i;

export function createApp(clientDist: string) {
  const app = express();

  // Staging must stay out of search results; a robots.txt would not do that.
  // On every site, pages with participants (many are under 18) and links that
  // carry a secret stay out too.
  const isStaging = process.env.NOINDEX === 'true';
  app.use((req, res, next) => {
    if (isStaging || NOINDEX_PATHS.test(req.path)) {
      res.set('X-Robots-Tag', 'noindex');
    }
    next();
  });

  app.use(
    // The built frontend's code and fonts are same-origin apart from Cloudflare Turnstile
    // on sign-in (its script and iframe).
    // Its map data is bundled, so it needs no tile server. Images may come from any
    // HTTPS host, because admins enter the URLs of mentor and judge photos and sponsor logos.
    // data: is for its own images (tinted favicon, CSS mask).
    helmet({
      contentSecurityPolicy: {
        directives: {
          'img-src': ["'self'", 'data:', 'https:'],
          'style-src': ["'self'"],
          'font-src': ["'self'"],
          'script-src': ["'self'", 'https://challenges.cloudflare.com'],
          'frame-src': ["'self'", 'https://challenges.cloudflare.com'],
        },
      },
    }),
  );
  app.use('/api/admin', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use(express.json({ limit: '100kb' }));
  app.use('/api/admin', admin);
  app.use('/api', health);
  app.use('/api', authRoutes);
  app.use('/api', emailSignIn);
  app.use('/api', googleSignIn);
  app.use('/api', me);
  app.use('/api/judges', judges);
  app.use('/api/leaderboard', leaderboard);
  app.use('/api/mentors', mentors);
  app.use('/api/people', people);
  app.use('/api/settings', settings);
  app.use('/api', invitations);
  app.use('/api', inviteLinks);
  app.use('/api', joinRequests);
  app.use('/api/sponsors', sponsors);
  app.use('/api/teams', teams);
  app.use('/api/tracks', tracks);
  app.use('/api/visits', visits);
  app.use('/api', () => {
    throw new AppError(404, 'not_found', 'This API route does not exist.');
  });
  app.use(serveClient(clientDist));
  app.use(handleError);
  return app;
}

export const app = createApp(
  fileURLToPath(new URL('../../client/dist', import.meta.url)),
);
