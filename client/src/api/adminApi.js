// The admin area's backend calls (server/API.md, "Admin API"). Errors are ApiErrors from client.js, like the public calls.
// The admin area only works with a backend: without one nobody is signed in, so it never opens.

import { API_URL, request } from './client.js';

const PATHS = {
  users: '/admin/users',
  user: (userId) => `/admin/users/${encodeURIComponent(userId)}`,
  teams: '/teams',
  incompleteTeams: '/admin/teams/incomplete',
  tracks: '/admin/tracks',
  track: (trackId) => `/admin/tracks/${encodeURIComponent(trackId)}`,
};

// Plain links: the browser downloads them with the session cookie (same origin).
export const PARTICIPANTS_CSV_URL = `${API_URL}/admin/export/participants.csv`;
export const TEAMS_CSV_URL = `${API_URL}/admin/export/teams.csv`;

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
