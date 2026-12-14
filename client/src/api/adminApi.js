// The admin area's backend calls (server/API.md, "Admin API"). Errors are ApiErrors from client.js, like the public calls.
// The admin area only works with a backend: without one nobody is signed in, so it never opens.

import { API_URL, request } from './client.js';

const PATHS = {
  settings: '/admin/settings',
  users: '/admin/users',
  teams: '/teams',
  incompleteTeams: '/admin/teams/incomplete',
  tracks: '/admin/tracks',
  track: (trackId) => `/admin/tracks/${encodeURIComponent(trackId)}`,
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
