import { beforeAll, expect, it } from 'vitest';
import i18n from '../../i18n/i18n.js';
import { diffFields, formatValue, hasErasedValues, namesById, targetLabel } from './logEntries.js';

beforeAll(() => i18n.changeLanguage('en'));

const changed = (before, after) => diffFields(before, after).filter((row) => row.isChanged).map((row) => row.field);

it('marks only the fields that differ, lists included', () => {
  const before = { name: 'Rakia', memberIds: ['u1', 'u2'], targetSize: 3, trackId: null };
  const after = { name: 'Rakia', memberIds: ['u1'], targetSize: 4, trackId: null };

  expect(diffFields(before, after).map((row) => row.field)).toEqual(['memberIds', 'name', 'targetSize', 'trackId']);
  expect(changed(before, after)).toEqual(['memberIds', 'targetSize']);
});

it('compares a nested object field by field', () => {
  const before = { project: { title: 'Old', repoUrl: null } };
  const after = { project: { title: 'New', repoUrl: null } };

  expect(diffFields(before, after)).toContainEqual({ field: 'project.title', before: 'Old', after: 'New', isChanged: true });
  expect(changed(before, after)).toEqual(['project.title']);
});

it('counts everything set on a created or deleted thing as changed, but not the empty fields', () => {
  const sponsor = { name: 'Acme', websiteUrl: null, isVisible: false };

  expect(changed(null, sponsor)).toEqual(['isVisible', 'name']);
  expect(changed(sponsor, null)).toEqual(['isVisible', 'name']);
});

it('has no fields for empty snapshots', () => {
  expect(diffFields({}, {})).toEqual([]);
});

it('writes values as text: names for known ids, Sofia time for dates, a dash for nothing', () => {
  const names = new Map([['u1', 'Ana']]);

  expect(formatValue(['u1', 'u9'], names)).toBe('Ana, u9');
  expect(formatValue([], names)).toBe('[]');
  const result = { id: 'r1', place: 1, awardBg: 'Първо място', awardEn: null };
  expect(formatValue([result], names)).toBe('1 · Първо място');
  expect(formatValue([{ id: 'r2', place: null, awardBg: null, awardEn: null }], names)).toBe('—');
  expect(formatValue('', names)).toBe('""');
  expect(formatValue(null, names)).toBe('—');
  expect(formatValue(false, names)).toBe('false');
  expect(formatValue(0, names)).toBe('0');
  // Sofia is two hours ahead of UTC in winter
  expect(formatValue('2027-02-01T22:30:00.000Z', names)).toBe('2 Feb 2027, 00:30');
});

it('shows a leaderboard move as the teams in their old and new order', () => {
  const names = namesById([], [{ id: 'u1', name: 'Ana', teamId: 'tm1', teamName: 'Rakia' }, { id: 'u2', name: 'Bo', teamId: 'tm2', teamName: 'Byte' }]);
  const [row] = diffFields({ teamIds: ['tm1', 'tm2'] }, { teamIds: ['tm2', 'tm1'] });

  expect(row.isChanged).toBe(true);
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

it('says an erased value was erased, in the page’s language', () => {
  const rows = diffFields(erasedEdit.before, erasedEdit.after);

  expect(hasErasedValues(rows)).toBe(true);
  expect(formatValue(rows[0].before, new Map())).toBe('erased with the account');
  expect(hasErasedValues(diffFields({ phone: '1' }, { phone: '2' }))).toBe(false);
});

it('tells a set, changed, emptied and unchanged text apart without showing it', () => {
  const noNames = new Map();
  const row = (before, after) => diffFields({ note: before }, { note: after })[0];

  expect(row(null, '[text]')).toMatchObject({ isChanged: true });
  expect(row('[text]', '[changed text]')).toMatchObject({ isChanged: true });
  expect(row('[text]', null)).toMatchObject({ isChanged: true });
  expect(row('[text]', '[text]')).toMatchObject({ isChanged: false });
  expect(formatValue('[text]', noNames)).toBe('a text (not kept here)');
  expect(formatValue('[changed text]', noNames)).toBe('a different text (not kept here)');
});

it('finds erased values inside a team’s project', () => {
  const snapshot = { name: 'Solo', project: { repoUrl: '[deleted]' } };

  expect(hasErasedValues(diffFields(snapshot, snapshot))).toBe(true);
  expect(hasErasedValues(diffFields(snapshot, null))).toBe(true);
});

it('calls a deleted account that, not by an erased or missing name', () => {
  const names = namesById([accountDelete, erasedEdit], []);

  expect(targetLabel(erasedEdit, names)).toBe('Account · deleted account (u9)');
  expect(targetLabel(accountDelete, names)).toBe('Account · deleted account (u9)');
});
