// The admin area's backend calls (server/API.md, "Admin API"). Errors are ApiErrors from client.js, like the public calls.
// The admin area only works with a backend: without one nobody is signed in, so it never opens.

import { API_URL, request } from './client.js';

const PATHS = {
  users: '/admin/users',
  teams: '/teams',
  incompleteTeams: '/admin/teams/incomplete',
  tracks: '/admin/tracks',
  track: (trackId) => `/admin/tracks/${encodeURIComponent(trackId)}`,
  log: '/admin/log',
  admins: '/admin/admins',
  admin: (userId) => `/admin/admins/${encodeURIComponent(userId)}`,
};

// Plain links: the browser downloads them with the session cookie (same origin).
export const PARTICIPANTS_CSV_URL = `${API_URL}/admin/export/participants.csv`;
export const TEAMS_CSV_URL = `${API_URL}/admin/export/teams.csv`;

export async function listUsers() {
  return (await request(PATHS.users)).users;
}

// The public team list: the admin API has no list of its own
export async function listTeams() {
  return (await request(PATHS.teams)).teams;
}

/** { teams, teamlessParticipants } */
export async function getIncompleteTeams() {
  return request(PATHS.incompleteTeams);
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

// Mentors, judges and sponsors share one shape: GET and POST /admin/<name>, PATCH and DELETE /admin/<name>/:id.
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

/** Every admin change, newest first. */
export async function listLogEntries() {
  return (await request(PATHS.log)).entries;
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
