import { afterEach, expect, test, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

// The backend answers 400 to any body on this endpoint, even an empty object.
test('a join request is a POST with no body', async () => {
  vi.stubEnv('VITE_API_URL', '/api');
  const fetch = vi.fn().mockResolvedValue(new Response('{}', { status: 201 }));
  vi.stubGlobal('fetch', fetch);
  // Imported after the stub: the API address is read when the module loads.
  const { requestToJoin } = await import('./hackathonApi.js');

  await requestToJoin('team-1');

  expect(fetch).toHaveBeenCalledWith('/api/teams/team-1/join-requests', {
    method: 'POST',
    headers: undefined,
    body: undefined,
    credentials: 'include',
  });
});
