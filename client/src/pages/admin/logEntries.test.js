import { beforeAll, expect, it } from 'vitest';
import i18n from '../../i18n/i18n.js';
import { changedFields, formatValue, isErased, namesById, targetLabel } from './logEntries.js';

beforeAll(() => i18n.changeLanguage('en'));

const changed = (before, after) => changedFields(before, after).map((row) => row.field);

it('keeps only the fields that differ, lists included', () => {
  const before = { name: 'Rakia', memberIds: ['u1', 'u2'], targetSize: 3, trackId: null };
  const after = { name: 'Rakia', memberIds: ['u1'], targetSize: 4, trackId: null };

  expect(changed(before, after)).toEqual(['memberIds', 'targetSize']);
});

it('keeps the person and the team an entry is about, also when they didn’t change', () => {
  expect(changed({ userId: 'u1', teamId: null }, { userId: 'u1', teamId: 'tm1' })).toEqual(['teamId', 'userId']);
  expect(changed({ id: 'r1', teamId: 'tm1', place: 2 }, { id: 'r1', teamId: 'tm1', place: 1 })).toEqual(['place', 'teamId']);
});

it('names an account without a name by its email', () => {
  const users = [{ id: 'u1', name: '', email: 'a@example.test', teamId: null }];

  expect(namesById([], users).get('u1')).toBe('a@example.test');
});

it('compares a nested object field by field', () => {
  const before = { project: { title: 'Old', repoUrl: null } };
  const after = { project: { title: 'New', repoUrl: null } };

  expect(changedFields(before, after)).toEqual([{ field: 'project.title', before: 'Old', after: 'New' }]);
});

it('counts everything set on a created or deleted thing as changed, but not the empty fields', () => {
  const sponsor = { name: 'Acme', websiteUrl: null, isVisible: false };

  expect(changed(null, sponsor)).toEqual(['isVisible', 'name']);
  expect(changed(sponsor, null)).toEqual(['isVisible', 'name']);
});

it('has no fields for empty snapshots', () => {
  expect(changedFields({}, {})).toEqual([]);
});

it('writes values as text: names for known ids, Sofia time for dates, a dash for nothing', () => {
  const names = new Map([['u1', 'Ana']]);

  expect(formatValue(['u1', 'u9'], names)).toBe('Ana, u9');
  expect(formatValue([], names)).toBe('[]');
  const result = { id: 'r1', place: 1, awardBg: 'Първо място', awardEn: null };
  expect(formatValue([result], names)).toBe('1 · Първо място');
  expect(formatValue([{ id: 'r2', place: null, awardBg: null, awardEn: null }], names)).toBe('-');
  expect(formatValue([{ ...result, order: 2 }], names)).toBe('1 · Първо място · order 2');
  expect(formatValue('', names)).toBe('""');
  expect(formatValue(null, names)).toBe('-');
  expect(formatValue(false, names)).toBe('false');
  expect(formatValue(0, names)).toBe('0');
  // Sofia is two hours ahead of UTC in winter
  expect(formatValue('2027-02-01T22:30:00.000Z', names)).toBe('2 Feb 2027, 00:30');
});

it('shows a leaderboard move as the teams in their old and new order', () => {
  const names = namesById([], [{ id: 'u1', name: 'Ana', teamId: 'tm1', teamName: 'Rakia' }, { id: 'u2', name: 'Bo', teamId: 'tm2', teamName: 'Byte' }]);
  const [row] = changedFields({ teamIds: ['tm1', 'tm2'] }, { teamIds: ['tm2', 'tm1'] });

  expect([row.before, row.after].map((ids) => formatValue(ids, names))).toEqual(['Rakia, Byte', 'Byte, Rakia']);
});

it('names targets from the accounts, then from the newest snapshot, and falls back to the id', () => {
  const entries = [
    { targetType: 'track', targetId: 't1', before: { nameBg: 'Ново' }, after: null },
    { targetType: 'track', targetId: 't1', before: { nameBg: 'Старо' }, after: { nameBg: 'Ново' } },
  ];
  const names = namesById(entries, [{ id: 'u1', name: 'Ana', teamId: 'tm1', teamName: 'Rakia' }, { id: 'u2', name: null }]);

  expect(targetLabel(entries[0], names)).toBe('Track · Ново');
  expect(targetLabel({ targetType: 'user', targetId: 'u1' }, names)).toBe('Account · Ana');
  expect(targetLabel({ targetType: 'team', targetId: 'tm1' }, names)).toBe('Team · Rakia');
  expect(targetLabel({ targetType: 'user', targetId: 'u2' }, names)).toBe('Account · u2');
  expect(targetLabel({ targetType: 'settings', targetId: '1' }, names)).toBe('Settings');
  expect(targetLabel({ targetType: 'leaderboard', targetId: 'results' }, names)).toBe('Leaderboard');
});

it('names a result from its English award when the Bulgarian one is empty', () => {
  const entry = { targetType: 'result', targetId: 'r1', before: null, after: { awardBg: null, awardEn: 'Best idea' } };

  expect(targetLabel(entry, namesById([entry], []))).toBe('Result · Best idea');
});

// What the server leaves of the entries about a deleted account (server/API.md)
const erasedEdit = {
  targetType: 'user',
  targetId: 'u9',
  before: { name: '[deleted]', phone: '[deleted]' },
  after: { name: '[deleted]', phone: '[deleted]' },
};
const accountDelete = { targetType: 'user', targetId: 'u9', before: { id: 'u9' }, after: null };

it('keeps an erased value, though it reads the same before and after, and says it was erased', () => {
  const rows = changedFields({ ...erasedEdit.before, grade: '9' }, { ...erasedEdit.after, grade: '9' });

  expect(rows.map((row) => row.field)).toEqual(['name', 'phone']);
  expect(rows.every(isErased)).toBe(true);
  expect(formatValue(rows[0].before, new Map())).toBe('erased with the account');
  expect(changedFields({ phone: '1' }, { phone: '2' }).some(isErased)).toBe(false);
});

it('tells a set, changed, emptied and unchanged text apart without showing it', () => {
  const noNames = new Map();

  expect(changed({ note: null }, { note: '[text]' })).toEqual(['note']);
  expect(changed({ note: '[text]' }, { note: '[changed text]' })).toEqual(['note']);
  expect(changed({ note: '[text]' }, { note: null })).toEqual(['note']);
  expect(changed({ note: '[text]' }, { note: '[text]' })).toEqual([]);
  expect(formatValue('[text]', noNames)).toBe('a text (not kept here)');
  expect(formatValue('[changed text]', noNames)).toBe('a different text (not kept here)');
});

it('finds erased values inside a team’s project', () => {
  const snapshot = { name: 'Solo', project: { repoUrl: '[deleted]' } };

  expect(changedFields(snapshot, snapshot)).toEqual([{ field: 'project.repoUrl', before: '[deleted]', after: '[deleted]' }]);
  expect(changedFields(snapshot, null).some(isErased)).toBe(true);
});

it('calls a deleted account that, not by an erased or missing name', () => {
  const names = namesById([accountDelete, erasedEdit], []);

  expect(targetLabel(erasedEdit, names)).toBe('Account · deleted account (u9)');
  expect(targetLabel(accountDelete, names)).toBe('Account · deleted account (u9)');
});
