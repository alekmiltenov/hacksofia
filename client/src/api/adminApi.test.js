import { afterEach, expect, test, vi } from 'vitest';
import * as api from './adminApi.js';

afterEach(() => vi.unstubAllGlobals());

const signal = expect.any(AbortSignal);
const json = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'include', signal });
const bare = (method) => ({ method, headers: {}, body: undefined, credentials: 'include', signal });

// server/API.md, "Admin team management" and "Admin team membership"
test('the admin team calls use the admin routes, with their bodies', async () => {
  const fetch = vi.fn().mockImplementation(() => Promise.resolve(new Response(JSON.stringify({ team: { id: 'rakia' } }))));
  vi.stubGlobal('fetch', fetch);

  await api.listTeams();
  expect(await api.createTeam({ name: 'Rakia', leaderId: 'ana' })).toEqual({ id: 'rakia' });
  await api.updateTeam('rakia', { mentorId: null });
  await api.deleteTeam('rakia');
  await api.addTeamMember('rakia', 'tina');
  await api.addTeamMember('rakia', 'sam', true);
  await api.removeTeamMember('rakia', 'boris');

  expect(fetch.mock.calls).toEqual([
    ['/api/admin/teams', bare('GET')],
    ['/api/admin/teams', json('POST', { name: 'Rakia', leaderId: 'ana' })],
    ['/api/admin/teams/rakia', json('PATCH', { mentorId: null })],
    ['/api/admin/teams/rakia', bare('DELETE')],
    ['/api/admin/teams/rakia/members', json('POST', { userId: 'tina' })],
    ['/api/admin/teams/rakia/members', json('POST', { userId: 'sam', deletesTeam: true })],
    ['/api/admin/teams/rakia/members/boris', bare('DELETE')],
  ]);
});

// server/API.md, "Admin users": the list has everybody, and only the people with the role `participant` are participants
test('listParticipants leaves out the admins and the master admin', async () => {
  const users = [
    { id: 'ana', role: 'participant' },
    { id: 'boris', role: 'admin' },
    { id: 'alek', role: 'master_admin' },
    { id: 'tina', role: 'participant' },
  ];
  vi.stubGlobal('fetch', vi.fn().mockImplementation(() => Promise.resolve(new Response(JSON.stringify({ users })))));

  expect(await api.listParticipants()).toEqual([users[0], users[3]]);
  expect(await api.listUsers()).toEqual(users);
});

// A form can be older than the saved item (another admin saved, or a move was still saving), so only its own changes go out
test('a content item is updated with only the fields that differ, and not at all without any', async () => {
  const fetch = vi.fn().mockImplementation(() => Promise.resolve(new Response('{}')));
  vi.stubGlobal('fetch', fetch);
  const mentor = { id: 'm1', name: 'Iva', company: null, contact: null, maxTeams: 3, isVisible: true, teamCount: 2 };

  await api.mentorsApi.save(mentor, { name: 'Iva', company: null, contact: null, maxTeams: 3, isVisible: true });
  expect(fetch).not.toHaveBeenCalled();

  await api.mentorsApi.save(mentor, { name: 'Iva', company: 'Acme', contact: 'Discord', maxTeams: 3, isVisible: false });
  await api.tracksApi.save(null, { nameBg: 'Уеб', nameEn: null });
  expect(fetch.mock.calls).toEqual([
    ['/api/admin/mentors/m1', json('PATCH', { company: 'Acme', contact: 'Discord', isVisible: false })],
    ['/api/admin/tracks', json('POST', { nameBg: 'Уеб', nameEn: null })],
  ]);
});

test('runSnapshot posts to /api/admin/snapshot and returns the snapshot summary', async () => {
  const snapshot = { deadline: '2027-02-08T12:00:00.000Z', recorded: 2, withoutRepo: 1, failed: [] };
  const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ snapshot })));
  vi.stubGlobal('fetch', fetch);

  expect(await api.runSnapshot()).toEqual(snapshot);
  // It asks GitHub once per team, so it may take minutes: no 20-second limit
  expect(fetch).toHaveBeenCalledWith('/api/admin/snapshot', { ...bare('POST'), signal: undefined });
});
