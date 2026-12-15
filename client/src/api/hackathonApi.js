// The ONLY place the frontend talks to the backend.
// Paths and response shapes are documented in server/API.md.

import { request, USE_MOCK_DATA } from './client.js';
import {
  fromRegistrationResponse,
  toMe,
  toLeaderboard,
  toPerson,
  toRegistrationBody,
  toTeam,
} from './adapters.js';
import * as mock from './mockApi.js';

const PATHS = {
  teams: '/teams',
  team: (teamId) => `/teams/${encodeURIComponent(teamId)}`,
  person: (personId) => `/people/${encodeURIComponent(personId)}`,
  peopleLookingForTeam: '/people?lookingForTeam=true',
  joinRequests: (teamId) => `/teams/${encodeURIComponent(teamId)}/join-requests`,
  settings: '/settings',
  sponsors: '/sponsors',
  tracks: '/tracks',
  leaderboard: '/leaderboard',
  me: '/me',
  invitation: (id, action) => `/invitations/${encodeURIComponent(id)}/${action}`,
  cancelJoinRequest: (id) => `/join-requests/${encodeURIComponent(id)}/cancel`,
  signInLink: '/auth/sign-in/magic-link',
  signInLinkInfo: (token) => `/auth/magic-link/info?token=${encodeURIComponent(token)}`,
  signInLinkConfirm: '/auth/magic-link/verify',
  googleSignIn: '/auth/sign-in/google',
  signOut: '/auth/sign-out',
};

export async function listTeams() {
  const raw = USE_MOCK_DATA ? await mock.listTeams() : (await request(PATHS.teams)).teams;
  return raw.map(toTeam);
}

export async function getTeam(teamId) {
  const raw = USE_MOCK_DATA ? await mock.getTeam(teamId) : (await request(PATHS.team(teamId))).team;
  return toTeam(raw);
}

export async function getPerson(personId) {
  const raw = USE_MOCK_DATA ? await mock.getPerson(personId) : (await request(PATHS.person(personId))).person;
  return toPerson(raw);
}

/** form: { teamName, captainName, email, teamSize, track, lookingForMembers } */
export async function registerTeam(form) {
  const body = toRegistrationBody(form);
  const raw = USE_MOCK_DATA ? await mock.registerTeam(body) : await request(PATHS.teams, { method: 'POST', body });
  return fromRegistrationResponse(raw);
}

export async function requestToJoin(teamId) {
  return USE_MOCK_DATA ? mock.requestToJoin(teamId) : request(PATHS.joinRequests(teamId), { method: 'POST' });
}

// Event content. Only called with a backend: without one the site shows config.js (see useEventContent).
export async function getEventSettings() {
  return (await request(PATHS.settings)).settings;
}

export async function getSponsors() {
  return (await request(PATHS.sponsors)).sponsors;
}

export async function getTracks() {
  return (await request(PATHS.tracks)).tracks;
}

// The example data has no results, so without a backend the leaderboard is never published.
export async function getLeaderboard() {
  return toLeaderboard(USE_MOCK_DATA ? { published: false } : await request(PATHS.leaderboard));
}

// Sessions. The example data has no accounts, so without a backend nobody is ever signed in.
export async function getMe() {
  return toMe(USE_MOCK_DATA ? { user: null } : await request(PATHS.me));
}

/** fields: any of the profile fields and `locale` (server/API.md, PATCH /api/me). Returns the new GET /me answer. */
export async function updateMe(fields) {
  return toMe(await request(PATHS.me, { method: 'PATCH', body: fields }));
}

/** Deletes the account and ends its session on the server. */
export async function deleteMe() {
  await request(PATHS.me, { method: 'DELETE' });
}

// The inbox. Nobody is signed in without a backend, so there's no example version.
export async function acceptInvitation(invitationId) {
  await request(PATHS.invitation(invitationId, 'accept'), { method: 'POST' });
}

export async function declineInvitation(invitationId) {
  await request(PATHS.invitation(invitationId, 'decline'), { method: 'POST' });
}

export async function cancelJoinRequest(joinRequestId) {
  await request(PATHS.cancelJoinRequest(joinRequestId), { method: 'POST' });
}

export async function requestSignInLink(email, turnstileToken) {
  if (!USE_MOCK_DATA) await request(PATHS.signInLink, { method: 'POST', body: { email, turnstileToken } });
}

/** The address an email sign-in link signs in. Doesn't use the link up. */
export async function getSignInLinkEmail(token) {
  return (await request(PATHS.signInLinkInfo(token))).email;
}

/** Uses the link up and signs in: the server sets the session cookie. */
export async function confirmSignInLink(token) {
  await request(PATHS.signInLinkConfirm, { method: 'POST', body: { token } });
}

/** The Google page to send the visitor to. Google sends them back to the home page, signed in. */
export async function getGoogleSignInUrl(turnstileToken) {
  return (await request(PATHS.googleSignIn, { method: 'POST', body: { turnstileToken } })).url;
}

export async function signOut() {
  await request(PATHS.signOut, { method: 'POST' });
}

/** Everyone without a team. */
export async function listPeopleLookingForTeam() {
  // Everyone in the example data is on a team
  const raw = USE_MOCK_DATA ? [] : (await request(PATHS.peopleLookingForTeam)).people;
  return raw.map(toPerson);
}

// Mentors and judges for the mentors page. Only called with a backend: the example data has none.
export async function getMentors() {
  return (await request('/mentors')).mentors;
}

export async function getJudges() {
  return (await request('/judges')).judges;
}
