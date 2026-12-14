// The admin area's backend calls (server/API.md, "Admin API"). Errors are ApiErrors from client.js, like the public calls.
// The admin area only works with a backend: without one nobody is signed in, so it never opens.

import { API_URL, request } from './client.js';

const PATHS = {
  users: '/admin/users',
  teams: '/teams',
  incompleteTeams: '/admin/teams/incomplete',
  adminTeams: '/admin/teams',
  adminTeam: (teamId) => `/admin/teams/${encodeURIComponent(teamId)}`,
  teamMembers: (teamId) => `/admin/teams/${encodeURIComponent(teamId)}/members`,
  teamMember: (teamId, userId) => `/admin/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(userId)}`,
  mentors: '/admin/mentors',
  tracks: '/admin/tracks',
  track: (trackId) => `/admin/tracks/${encodeURIComponent(trackId)}`,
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

/** Every mentor, hidden ones too, each with its teamCount. */
export async function listMentors() {
  return (await request(PATHS.mentors)).mentors;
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
