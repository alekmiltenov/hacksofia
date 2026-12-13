/* global __ENV */
import { check, sleep } from 'k6';
import http from 'k6/http';

const baseUrl = __ENV.BASE_URL ?? 'http://127.0.0.1:3000';
const profile = __ENV.PROFILE ?? 'smoke';

if (
  !/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(baseUrl) ||
  Number(baseUrl.split(':').at(-1)) > 65535
) {
  throw new Error('BASE_URL must be an HTTP origin on 127.0.0.1 with a port.');
}

if (profile !== 'smoke' && profile !== 'capacity') {
  throw new Error('PROFILE must be smoke or capacity.');
}

export const options = {
  scenarios: {
    public_reads:
      profile === 'smoke'
        ? { executor: 'constant-vus', vus: 1, duration: '5s' }
        : {
            executor: 'ramping-vus',
            startVUs: 0,
            stages: [
              { duration: '1m', target: 500 },
              { duration: '2m', target: 500 },
              { duration: '30s', target: 0 },
            ],
          },
  },
  thresholds: {
    checks: ['rate==1'],
    http_req_failed: ['rate==0'],
  },
};

const reads = [
  {
    path: '/api/settings',
    hasExpectedShape: (body) =>
      typeof body?.settings?.themeRevealed === 'boolean' &&
      typeof body.settings.leaderboardPublished === 'boolean',
  },
  {
    path: '/api/teams',
    hasExpectedShape: (body) =>
      Array.isArray(body?.teams) &&
      body.teams.every(
        (team) => typeof team?.id === 'string' && Array.isArray(team.members),
      ),
  },
  {
    path: '/api/mentors',
    hasExpectedShape: (body) =>
      Array.isArray(body?.mentors) &&
      body.mentors.every(
        (mentor) =>
          typeof mentor?.id === 'string' && Number.isInteger(mentor.freeSpots),
      ),
  },
];

export default function readPublicEndpoints() {
  for (const { path, hasExpectedShape } of reads) {
    const response = http.get(baseUrl + path, { redirects: 0 });
    let body;
    try {
      body = JSON.parse(response.body);
    } catch {
      // Record malformed responses in the check summary.
    }

    check(response, {
      [`${path} returns 200`]: (result) => result.status === 200,
      [`${path} returns expected JSON`]: () => hasExpectedShape(body),
    });
  }
  sleep(1);
}
