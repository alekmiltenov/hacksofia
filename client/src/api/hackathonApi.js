// The public and account calls. adminApi.js and teamApi.js hold the admin area's and the team tools'; all three go through
// request() in client.js.
// Paths and response shapes are documented in server/API.md.

import { API_URL, request } from './client.js';
import { toLeaderboard, toMe, toPerson, toTeam } from './adapters.js';

const PATHS = {
  teams: '/teams',
  team: (teamId) => `/teams/${encodeURIComponent(teamId)}`,
  person: (personId) => `/people/${encodeURIComponent(personId)}`,
  peopleLookingForTeam: '/people?lookingForTeam=true',
  joinRequests: (teamId) => `/teams/${encodeURIComponent(teamId)}/join-requests`,
  joinWithInviteLink: (token) => `/join/${encodeURIComponent(token)}`,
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
  visits: '/visits',
};

export async function listTeams() {
  return (await request(PATHS.teams)).teams.map(toTeam);
}

export async function getTeam(teamId) {
  return toTeam((await request(PATHS.team(teamId))).team);
}

export async function getPerson(personId) {
  return toPerson((await request(PATHS.person(personId))).person);
}

/** The caller becomes the new team's leader. Returns the team. */
export async function createTeam(name) {
  return toTeam((await request(PATHS.teams, { method: 'POST', body: { name } })).team);
}

export async function requestToJoin(teamId) {
  await request(PATHS.joinRequests(teamId), { method: 'POST' });
}

/** Joins the team of an invite link at once. Returns the team. */
export async function joinWithInviteLink(token) {
  return toTeam((await request(PATHS.joinWithInviteLink(token), { method: 'POST' })).team);
}

// Event content (see useEventContent).
export async function getEventSettings() {
  return (await request(PATHS.settings)).settings;
}

export async function getSponsors() {
  return (await request(PATHS.sponsors)).sponsors;
}

export async function getTracks() {
  return (await request(PATHS.tracks)).tracks;
}

export async function getLeaderboard() {
  return toLeaderboard(await request(PATHS.leaderboard));
}

export async function getMe() {
  return toMe(await request(PATHS.me));
}

/** fields: any of the profile fields and `locale` (server/API.md, PATCH /api/me). Returns the new GET /me answer. */
export async function updateMe(fields) {
  return toMe(await request(PATHS.me, { method: 'PATCH', body: fields }));
}

/** Deletes the account and ends its session on the server. */
export async function deleteMe() {
  await request(PATHS.me, { method: 'DELETE' });
}

// The inbox.
export async function acceptInvitation(invitationId) {
  await request(PATHS.invitation(invitationId, 'accept'), { method: 'POST' });
}

export async function declineInvitation(invitationId) {
  await request(PATHS.invitation(invitationId, 'decline'), { method: 'POST' });
}

export async function cancelJoinRequest(joinRequestId) {
  await request(PATHS.cancelJoinRequest(joinRequestId), { method: 'POST' });
}

export async function requestSignInLink(email, turnstileToken, locale) {
  await request(PATHS.signInLink, { method: 'POST', body: { email, turnstileToken, locale } });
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
  return (await request(PATHS.peopleLookingForTeam)).people.map(toPerson);
}

// Mentors, for the mentors page and the team tools, and judges.
export async function getMentors() {
  return (await request('/mentors')).mentors;
}

export async function getJudges() {
  return (await request('/judges')).judges;
}

/** A beacon still goes out while the page is being closed. Nobody waits for the answer. */
export function sendVisitReport(report) {
  navigator.sendBeacon(API_URL + PATHS.visits, new Blob([JSON.stringify(report)], { type: 'application/json' }));
}
