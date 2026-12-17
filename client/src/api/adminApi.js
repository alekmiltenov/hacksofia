// The admin area's backend calls (server/API.md, "Admin API"). Errors are ApiErrors from client.js, like the public calls.

import { API_URL, request } from './client.js';

const PATHS = {
  settings: '/admin/settings',
  users: '/admin/users',
  user: (userId) => `/admin/users/${encodeURIComponent(userId)}`,
  incompleteTeams: '/admin/teams/incomplete',
  adminTeams: '/admin/teams',
  adminTeam: (teamId) => `/admin/teams/${encodeURIComponent(teamId)}`,
  teamMembers: (teamId) => `/admin/teams/${encodeURIComponent(teamId)}/members`,
  teamMember: (teamId, userId) => `/admin/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(userId)}`,
  log: '/admin/log',
  snapshot: '/admin/snapshot',
  waitingEmails: '/admin/waiting-emails',
  statistics: '/admin/statistics',
  admins: '/admin/admins',
  admin: (userId) => `/admin/admins/${encodeURIComponent(userId)}`,
};

// Plain links: the browser downloads them with the session cookie (same origin).
export const PARTICIPANTS_CSV_URL = `${API_URL}/admin/export/participants.csv`;
export const TEAMS_CSV_URL = `${API_URL}/admin/export/teams.csv`;

export async function getAdminSettings() {
  return (await request(PATHS.settings)).settings;
}

/** body: only the settings to change (server/API.md). Returns { settings }, all of them. */
export async function updateAdminSettings(body) {
  return request(PATHS.settings, { method: 'PATCH', body });
}

export async function listUsers() {
  return (await request(PATHS.users)).users;
}

// Admins aren't participants: they don't count, and the lists of people to match or edit don't offer them
export async function listParticipants() {
  return (await listUsers()).filter((user) => user.role === 'participant');
}

/** body: any profile fields, `email`, or `avatar: null` (server/API.md). Returns the updated user. */
export async function updateUser(userId, body) {
  return (await request(PATHS.user(userId), { method: 'PATCH', body })).user;
}

export async function deleteUser(userId) {
  await request(PATHS.user(userId), { method: 'DELETE' });
}

// Unlike the public list, this one keeps a hidden mentor, so the team form never shows "No mentor" for a team that has one
export async function listTeams() {
  return (await request(PATHS.adminTeams)).teams;
}

/** { teams, teamlessParticipants } */
export async function getIncompleteTeams() {
  return request(PATHS.incompleteTeams);
}

/** body: { name, leaderId } */
export async function createTeam(body) {
  return (await request(PATHS.adminTeams, { method: 'POST', body })).team;
}

/** body: any of name, leaderId, trackId, mentorId, targetSize, stack, openRoles and the project fields */
export async function updateTeam(teamId, body) {
  return (await request(PATHS.adminTeam(teamId), { method: 'PATCH', body })).team;
}

export async function deleteTeam(teamId) {
  await request(PATHS.adminTeam(teamId), { method: 'DELETE' });
}

/**
 * Adds a teamless user, or moves them from their current team. Moving someone who is alone in their team deletes it:
 * without `deletesTeam` that fails with `move_deletes_team`, and `error.fields.teamName` names the team.
 */
export async function addTeamMember(teamId, userId, deletesTeam = false) {
  const body = deletesTeam ? { userId, deletesTeam } : { userId };
  return (await request(PATHS.teamMembers(teamId), { method: 'POST', body })).team;
}

export async function removeTeamMember(teamId, userId) {
  await request(PATHS.teamMember(teamId, userId), { method: 'DELETE' });
}

// Tracks, mentors, judges, sponsors and results share one shape: GET and POST /admin/<name>, PATCH and DELETE /admin/<name>/:id.
// list() → the items; save(item, body) creates (item null) or updates; remove(item) deletes.
// An update sends only the fields that differ from item, so it can't overwrite what another admin changed meanwhile.
// With nothing changed it sends nothing: the server refuses an empty PATCH.
function contentList(name) {
  const path = `/admin/${name}`;
  const itemPath = (item) => `${path}/${encodeURIComponent(item.id)}`;
  return {
    list: async () => (await request(path))[name],
    save: async (item, body) => {
      if (!item) return request(path, { method: 'POST', body });
      const isChanged = ([field, value]) => value !== (item[field] ?? null);
      const changes = Object.fromEntries(Object.entries(body).filter(isChanged));
      if (Object.keys(changes).length > 0) return request(itemPath(item), { method: 'PATCH', body: changes });
    },
    remove: (item) => request(itemPath(item), { method: 'DELETE' }),
  };
}

export const tracksApi = contentList('tracks');
export const mentorsApi = contentList('mentors');
export const judgesApi = contentList('judges');
export const sponsorsApi = contentList('sponsors');
export const resultsApi = contentList('results'); // listed in leaderboard order

/** Saves the order of all results in one request; results is the whole list, in its new order. */
export function reorderResults(results) {
  return request('/admin/results/order', { method: 'PUT', body: { resultIds: results.map((result) => result.id) } });
}

/** Every admin change, newest first. */
export async function listLogEntries() {
  return (await request(PATHS.log)).entries;
}

/** Records each team's latest GitHub commit before the submission deadline. */
export async function runSnapshot() {
  return (await request(PATHS.snapshot, { method: 'POST', hasTimeout: false })).snapshot;
}

/** The visits of the last `days` (7, 30 or 90): the numbers, per day, and by source, place and section (server/API.md). */
export async function getStatistics(days) {
  return (await request(`${PATHS.statistics}?days=${days}`)).statistics;
}

/** How many people left their email while sign-ups were off. */
export async function getWaitingCount() {
  return (await request(PATHS.waitingEmails)).count;
}

/** Emails everybody waiting that registration is open. Returns how many emails were sent. */
export async function emailWaitingPeople() {
  return (await request(`${PATHS.waitingEmails}/send`, { method: 'POST', hasTimeout: false })).sent;
}

// Master admin only: who has admin access (the list of admins is in listUsers, by role)
export async function grantAdmin(userId) {
  await request(PATHS.admins, { method: 'POST', body: { userId } });
}

export async function revokeAdmin(userId) {
  await request(PATHS.admin(userId), { method: 'DELETE' });
}
