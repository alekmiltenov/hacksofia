// The admin area's backend calls (server/API.md, "Admin API"). Errors are ApiErrors from client.js, like the public calls.
// The admin area only works with a backend: without one nobody is signed in, so it never opens.

import { API_URL, request } from './client.js';

const PATHS = {
  settings: '/admin/settings',
  results: '/admin/results',
  result: (resultId) => `/admin/results/${encodeURIComponent(resultId)}`,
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

// Returned in leaderboard order
export async function listResults() {
  return (await request(PATHS.results)).results;
}

/** body: { teamId, place, awardBg, awardEn, note, order } */
export async function createResult(body) {
  return (await request(PATHS.results, { method: 'POST', body })).result;
}

export async function updateResult(resultId, body) {
  return (await request(PATHS.result(resultId), { method: 'PATCH', body })).result;
}

export async function deleteResult(resultId) {
  await request(PATHS.result(resultId), { method: 'DELETE' });
}
