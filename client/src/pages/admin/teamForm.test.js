import { expect, it } from 'vitest';
import { filledProjectCount, splitList, toTeamForm, toTeamPatch } from './teamForm.js';

const TEAM = {
  id: 'team1',
  name: 'Rakia',
  leaderId: 'u1',
  members: [{ id: 'u1', name: 'Ana' }, { id: 'u2', name: 'Boris' }],
  track: { id: 'tr1', nameBg: 'Здраве', nameEn: 'Health' },
  mentor: null,
  stack: ['React', 'Node'],
  openRoles: [],
  targetSize: 4,
  project: { title: 'Rakia app', description: null, repoUrl: 'https://github.com/a/b', websiteUrl: null },
};

it('sends nothing when nothing changed, even if a list was retyped', () => {
  expect(toTeamPatch({ ...toTeamForm(TEAM), stack: 'React ,Node,' })).toEqual({});
});

it('sends only the changed fields, as the API wants them', () => {
  const values = {
    ...toTeamForm(TEAM),
    name: '  Rakia 2 ',
    leaderId: 'u2',
    trackId: '',
    mentorId: 'm1',
    targetSize: '5',
    openRoles: 'Designer, , Backend',
    projectTitle: '',
    websiteUrl: 'https://rakia.example',
  };
  expect(toTeamPatch(values)).toEqual({
    name: 'Rakia 2',
    leaderId: 'u2',
    trackId: null,
    mentorId: 'm1',
    targetSize: 5,
    openRoles: ['Designer', 'Backend'],
    projectTitle: null,
    websiteUrl: 'https://rakia.example',
  });
});

it('clears the target size and the stack', () => {
  expect(toTeamPatch({ ...toTeamForm(TEAM), targetSize: '', stack: '' })).toEqual({ targetSize: null, stack: [] });
});

it('splits a comma list and counts the filled project fields', () => {
  expect(splitList(' a, b ,,c ')).toEqual(['a', 'b', 'c']);
  expect(filledProjectCount(TEAM)).toBe(2);
});
