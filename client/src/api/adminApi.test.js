import { afterEach, expect, test, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

// Imported after the stubs: the API address is read when the module loads.
async function loadApi() {
  vi.stubEnv('VITE_API_URL', '/api');
  const fetch = vi.fn().mockImplementation(() => Promise.resolve(new Response(JSON.stringify({ team: { id: 'rakia' } }))));
  vi.stubGlobal('fetch', fetch);
  return { api: await import('./adminApi.js'), fetch };
}

const json = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'include' });
const bare = (method) => ({ method, headers: undefined, body: undefined, credentials: 'include' });

// server/API.md, "Admin team management" and "Admin team membership"
test('the admin team calls use the admin routes, with their bodies', async () => {
  const { api, fetch } = await loadApi();

  expect(await api.createTeam({ name: 'Rakia', leaderId: 'ana' })).toEqual({ id: 'rakia' });
  await api.updateTeam('rakia', { mentorId: null });
  await api.deleteTeam('rakia');
  await api.addTeamMember('rakia', 'tina');
  await api.addTeamMember('rakia', 'sam', true);
  await api.removeTeamMember('rakia', 'boris');

  expect(fetch.mock.calls).toEqual([
    ['/api/admin/teams', json('POST', { name: 'Rakia', leaderId: 'ana' })],
    ['/api/admin/teams/rakia', json('PATCH', { mentorId: null })],
    ['/api/admin/teams/rakia', bare('DELETE')],
    ['/api/admin/teams/rakia/members', json('POST', { userId: 'tina' })],
    ['/api/admin/teams/rakia/members', json('POST', { userId: 'sam', deletesTeam: true })],
    ['/api/admin/teams/rakia/members/boris', bare('DELETE')],
  ]);
});

test('runSnapshot posts to /api/admin/snapshot and returns the snapshot summary', async () => {
  vi.stubEnv('VITE_API_URL', '/api');
  const snapshot = { deadline: '2027-02-08T12:00:00.000Z', recorded: 2, withoutRepo: 1, failed: [] };
  const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ snapshot })));
  vi.stubGlobal('fetch', fetch);
  const api = await import('./adminApi.js');

  expect(await api.runSnapshot()).toEqual(snapshot);
  expect(fetch).toHaveBeenCalledWith('/api/admin/snapshot', bare('POST'));
});
