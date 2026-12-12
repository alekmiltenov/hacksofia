import express from 'express';
import helmet from 'helmet';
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
import { me } from './routes/me.js';
import { mentors } from './routes/mentors.js';
import { people } from './routes/people.js';
import { settings } from './routes/settings.js';
import { sponsors } from './routes/sponsors.js';
import { teams } from './routes/teams.js';
import { tracks } from './routes/tracks.js';

export const app = express();

app.use(helmet());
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
app.use('/api/mentors', mentors);
app.use('/api/people', people);
app.use('/api/settings', settings);
app.use('/api', invitations);
app.use('/api', inviteLinks);
app.use('/api', joinRequests);
app.use('/api/sponsors', sponsors);
app.use('/api/teams', teams);
app.use('/api/tracks', tracks);
app.use('/api', () => {
  throw new AppError(404, 'not_found', 'This API route does not exist.');
});
app.use(handleError);
