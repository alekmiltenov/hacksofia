import { Router, type Response } from 'express';
import { getSession } from '../lib/auth.js';
import { getRole } from '../lib/roles.js';
import { db } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import { requireShownAccount } from '../lib/require-shown-account.js';
import { requireSiteOrigin } from '../lib/require-site-origin.js';
import { adminAdmins } from './admin/admins.js';
import { adminExport } from './admin/export.js';
import { adminIncompleteTeams } from './admin/incomplete-teams.js';
import { adminJudges } from './admin/judges.js';
import { adminLog } from './admin/log.js';
import { adminMentors } from './admin/mentors.js';
import { adminResults } from './admin/results.js';
import { adminSettings } from './admin/settings.js';
import { adminSnapshot } from './admin/snapshot.js';
import { adminSponsors } from './admin/sponsors.js';
import { adminStatistics } from './admin/statistics.js';
import { adminTeamMembers } from './admin/team-members.js';
import { adminTeams } from './admin/teams.js';
import { adminTracks } from './admin/tracks.js';
import { adminUsers } from './admin/users.js';
import { adminWaitingEmails } from './admin/waiting-emails.js';

export type AdminResponse = Response<unknown, { adminId: string }>;

export const admin = Router();

admin.use(async (req, res: AdminResponse, next) => {
  const session = await getSession(req.headers.cookie);
  if (session) requireShownAccount(req, session.user.id);
  const user = session
    ? await db.user.findUnique({
        where: { id: session.user.id },
        select: { id: true, email: true, emailVerified: true, role: true },
      })
    : null;
  if (!user) {
    throw new AppError(
      401,
      'not_logged_in',
      'Sign in to access the admin API.',
    );
  }
  if (getRole(user) === 'participant') {
    throw new AppError(403, 'forbidden', 'Admin access is required.');
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    requireSiteOrigin(req, 'Use the admin API from the site origin.');
  }
  res.locals.adminId = user.id;
  next();
});

admin.use('/admins', adminAdmins);
admin.use('/log', adminLog);
admin.use('/mentors', adminMentors);
admin.use('/settings', adminSettings);
admin.use('/sponsors', adminSponsors);
admin.use('/statistics', adminStatistics);
admin.use('/teams/incomplete', adminIncompleteTeams);
admin.use('/teams', adminTeams);
admin.use('/teams', adminTeamMembers);
admin.use('/tracks', adminTracks);
admin.use('/users', adminUsers);
admin.use('/export', adminExport);
admin.use('/results', adminResults);
admin.use('/judges', adminJudges);
admin.use('/snapshot', adminSnapshot);
admin.use('/waiting-emails', adminWaitingEmails);
