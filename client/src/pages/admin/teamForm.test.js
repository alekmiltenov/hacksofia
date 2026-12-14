import { expect, it } from 'vitest';
import { filledProjectCount, splitLines, toTeamForm, toTeamPatch } from './teamForm.js';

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
  expect(toTeamPatch({ ...toTeamForm(TEAM), stack: ' React\nNode\n\n' })).toEqual({});
});

it('sends only the changed fields, as the API wants them', () => {
  const values = {
    ...toTeamForm(TEAM),
    name: '  Rakia 2 ',
    leaderId: 'u2',
    trackId: '',
    mentorId: 'm1',
    targetSize: '5',
    openRoles: 'Designer\n \nBackend, APIs',
    projectTitle: '',
    websiteUrl: 'https://rakia.example',
  };
  expect(toTeamPatch(values)).toEqual({
    name: 'Rakia 2',
    leaderId: 'u2',
    trackId: null,
    mentorId: 'm1',
    targetSize: 5,
    openRoles: ['Designer', 'Backend, APIs'],
    projectTitle: null,
    websiteUrl: 'https://rakia.example',
  });
});

it('clears the target size and the stack', () => {
  expect(toTeamPatch({ ...toTeamForm(TEAM), targetSize: '', stack: '' })).toEqual({ targetSize: null, stack: [] });
});

it('splits a list by lines, keeping commas inside an item, and counts the filled project fields', () => {
  expect(splitLines(' a\n b, c \n\nd ')).toEqual(['a', 'b, c', 'd']);
  expect(filledProjectCount(TEAM)).toBe(2);
});
