// The admin area's backend calls (server/API.md, "Admin API"). Errors are ApiErrors from client.js, like the public calls.
// The admin area only works with a backend: without one nobody is signed in, so it never opens.

import { API_URL, request } from './client.js';

const PATHS = {
  settings: '/admin/settings',
  users: '/admin/users',
  user: (userId) => `/admin/users/${encodeURIComponent(userId)}`,
  teams: '/teams',
  incompleteTeams: '/admin/teams/incomplete',
  adminTeams: '/admin/teams',
  adminTeam: (teamId) => `/admin/teams/${encodeURIComponent(teamId)}`,
  teamMembers: (teamId) => `/admin/teams/${encodeURIComponent(teamId)}/members`,
  teamMember: (teamId, userId) => `/admin/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(userId)}`,
  tracks: '/admin/tracks',
  track: (trackId) => `/admin/tracks/${encodeURIComponent(trackId)}`,
  log: '/admin/log',
  snapshot: '/admin/snapshot',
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

/** body: any profile fields, `email`, or `avatar: null` (server/API.md). Returns the updated user. */
export async function updateUser(userId, body) {
  return (await request(PATHS.user(userId), { method: 'PATCH', body })).user;
}

export async function deleteUser(userId) {
  await request(PATHS.user(userId), { method: 'DELETE' });
}

// The public team list: the admin API has no list of its own
export async function listTeams() {
  return (await request(PATHS.teams)).teams;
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

/** Adds a teamless user, or moves them from their current team. */
export async function addTeamMember(teamId, userId) {
  return (await request(PATHS.teamMembers(teamId), { method: 'POST', body: { userId } })).team;
}

export async function removeTeamMember(teamId, userId) {
  await request(PATHS.teamMember(teamId, userId), { method: 'DELETE' });
}

export async function listTracks() {
  return (await request(PATHS.tracks)).tracks;
}

/** body: { nameBg, nameEn } */
export async function createTrack(body) {
  return (await request(PATHS.tracks, { method: 'POST', body })).track;
}

export async function updateTrack(trackId, body) {
  return (await request(PATHS.track(trackId), { method: 'PATCH', body })).track;
}

export async function deleteTrack(trackId) {
  await request(PATHS.track(trackId), { method: 'DELETE' });
}

// Mentors, judges, sponsors and results share one shape: GET and POST /admin/<name>, PATCH and DELETE /admin/<name>/:id.
// list() → the items; save(item, body) creates (item null) or updates; remove(item) deletes.
function contentList(name) {
  const path = `/admin/${name}`;
  const itemPath = (item) => `${path}/${encodeURIComponent(item.id)}`;
  return {
    list: async () => (await request(path))[name],
    save: (item, body) => request(item ? itemPath(item) : path, { method: item ? 'PATCH' : 'POST', body }),
    remove: (item) => request(itemPath(item), { method: 'DELETE' }),
  };
}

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
  return (await request(PATHS.snapshot, { method: 'POST' })).snapshot;
}

// Master admin only: who has admin access
export async function listAdmins() {
  return (await request(PATHS.admins)).admins;
}

export async function grantAdmin(userId) {
  await request(PATHS.admins, { method: 'POST', body: { userId } });
}

export async function revokeAdmin(userId) {
  await request(PATHS.admin(userId), { method: 'DELETE' });
}
