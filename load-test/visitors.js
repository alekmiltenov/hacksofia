/* global __ENV, __VU */
import { sleep } from 'k6';
import http from 'k6/http';

const BASE_URL = __ENV.BASE_URL;
// Values of the session cookie, comma-separated. See README.md.
const SESSION_COOKIES = __ENV.SESSION_COOKIES
  ? __ENV.SESSION_COOKIES.split(',')
  : [];

export const options = {
  stages: [
    { duration: '2m', target: 500 },
    { duration: '5m', target: 500 },
    { duration: '1m', target: 0 },
  ],
  thresholds: {
    // Past half a second a page starts to feel slow.
    http_req_duration: ['p(95)<500'],
    // Room for a few network hiccups, not for a server that refuses requests.
    http_req_failed: ['rate<0.01'],
  },
};

export function setup() {
  if (!BASE_URL) {
    throw new Error('Set BASE_URL to the address of the site.');
  }
  for (const cookie of SESSION_COOKIES) {
    const me = http.get(`${BASE_URL}/api/me`, sessionParams(cookie));
    // A bad cookie still gets 200, so the run would measure signed-out visitors.
    if (!me.json('user')) {
      throw new Error('A cookie in SESSION_COOKIES is not signed in.');
    }
  }
  const { teams } = http.get(`${BASE_URL}/api/teams`).json();
  if (!teams.length) {
    throw new Error('The site has no teams: add data before load-testing it.');
  }
  return { teamIds: teams.map((team) => team.id) };
}

// One run is one visitor opening one page.
export default function ({ teamIds }) {
  // Undefined (signed out) when no cookies were given.
  const cookie = SESSION_COOKIES[__VU % SESSION_COOKIES.length];

  // The site loads these once per visit; asking on every page makes the test a worst case.
  http.batch([
    ['GET', `${BASE_URL}/api/me`, null, sessionParams(cookie)],
    `${BASE_URL}/api/settings`,
    `${BASE_URL}/api/sponsors`,
    `${BASE_URL}/api/tracks`,
  ]);

  const page = Math.random();
  if (page < 0.4) {
    http.get(`${BASE_URL}/api/teams`);
  } else if (page < 0.7) {
    const teamId = teamIds[Math.floor(Math.random() * teamIds.length)];
    http.get(`${BASE_URL}/api/teams/${teamId}`);
  } else if (page < 0.8) {
    http.get(`${BASE_URL}/api/people?lookingForTeam=true`);
  } else if (page < 0.9) {
    http.get(`${BASE_URL}/api/mentors`);
  } else {
    http.get(`${BASE_URL}/api/leaderboard`);
  }

  // The visitor reads for 3 to 8 seconds before opening the next page.
  sleep(3 + Math.random() * 5);
}

function sessionParams(cookie) {
  return cookie
    ? { headers: { Cookie: `__Host-better-auth.session_token=${cookie}` } }
    : {};
}
