// The ONLY place the frontend talks to the backend.
// Paths match the contract in README.md. Change a path here if your backend uses a different one.

import { request, USE_MOCK_DATA } from './client.js';
import {
  fromRegistrationResponse,
  toEventSettings,
  toPerson,
  toRegistrationBody,
  toSponsors,
  toTeam,
  toTracks,
} from './adapters.js';
import * as mock from './mockApi.js';

const PATHS = {
  teams: '/teams',
  team: (teamId) => `/teams/${encodeURIComponent(teamId)}`,
  person: (personId) => `/people/${encodeURIComponent(personId)}`,
  joinRequests: (teamId) => `/teams/${encodeURIComponent(teamId)}/join-requests`,
  settings: '/settings',
  sponsors: '/sponsors',
  tracks: '/tracks',
};

export async function listTeams() {
  const raw = USE_MOCK_DATA ? await mock.listTeams() : await request(PATHS.teams);
  return raw.map(toTeam);
}

export async function getTeam(teamId) {
  const raw = USE_MOCK_DATA ? await mock.getTeam(teamId) : await request(PATHS.team(teamId));
  return toTeam(raw);
}

export async function getPerson(personId) {
  const raw = USE_MOCK_DATA ? await mock.getPerson(personId) : await request(PATHS.person(personId));
  return toPerson(raw);
}

/** form: { teamName, captainName, email, teamSize, track, lookingForMembers } */
export async function registerTeam(form) {
  const body = toRegistrationBody(form);
  const raw = USE_MOCK_DATA ? await mock.registerTeam(body) : await request(PATHS.teams, { method: 'POST', body });
  return fromRegistrationResponse(raw);
}

export async function requestToJoin(teamId) {
  return USE_MOCK_DATA ? mock.requestToJoin(teamId) : request(PATHS.joinRequests(teamId), { method: 'POST', body: {} });
}

// Event content. Only called with a backend: without one the site shows config.js (see useEventContent).
export async function getEventSettings() {
  return toEventSettings((await request(PATHS.settings)).settings);
}

export async function getSponsors() {
  return toSponsors((await request(PATHS.sponsors)).sponsors);
}

export async function getTracks() {
  return toTracks((await request(PATHS.tracks)).tracks);
}
