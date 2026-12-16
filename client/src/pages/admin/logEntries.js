// What the log page reads out of the entries of GET /api/admin/log (server/API.md).

import { formatDate } from '../../i18n/format.js';
import i18n from '../../i18n/i18n.js';

const API_DATE = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/;
// What the server puts in place of every value it erases when an account is deleted
const DELETED = '[deleted]';
// What the server puts in place of free text (allergies, a result's note): it can name people, so only
// whether it was set, changed or emptied (null) is logged
const TEXT = '[text]';
const CHANGED_TEXT = '[changed text]';
// One row of settings, one leaderboard, one waiting list: they need no name
export const SINGLE_TARGETS = ['settings', 'leaderboard', 'waiting_emails'];
// Who was added to a team, whose result it is: the entry's title doesn't say it, so these show even when they didn't change
const KEPT_FIELDS = ['userId', 'teamId'];

/** A change the server made by itself (the timed repo snapshot), with no account behind it. */
export const isAutomatic = ({ adminId }) => adminId === 'system';

/** The fields that changed, before and after, plus KEPT_FIELDS and the erased ones. Nested objects become "project.title". */
export function changedFields(before, after) {
  const from = flatten(before);
  const to = flatten(after);
  const fields = [...new Set([...Object.keys(from), ...Object.keys(to)])].sort();
  return fields
    .map((field) => ({ field, before: from[field], after: to[field] }))
    .filter((row) => KEPT_FIELDS.includes(row.field) || isErased(row) || isChanged(row));
}

// A missing field and a null one are both "not set"
const isChanged = (row) => JSON.stringify(row.before ?? null) !== JSON.stringify(row.after ?? null);

/** An erased value reads the same before and after, so whether it changed can't be told. */
export const isErased = (row) => row.before === DELETED || row.after === DELETED;

/** id → name: the accounts and teams that exist now, then what snapshots call everything else. */
export function namesById(entries, users) {
  const names = new Map();
  for (const user of users) {
    // No name until the profile is filled in. An account that isn't in the map is a deleted one
    names.set(user.id, user.name || user.email);
    if (user.teamId) names.set(user.teamId, user.teamName);
  }
  // Entries are newest first, so the first name found is the latest one
  for (const { targetId, before, after } of entries) {
    const name = nameIn(after) ?? nameIn(before);
    if (name && !names.has(targetId)) names.set(targetId, name);
  }
  return names;
}

export function targetLabel({ targetType, targetId }, names) {
  const type = i18n.t(`admin.log.targets.${targetType}`, targetType);
  if (SINGLE_TARGETS.includes(targetType)) return type;
  const isGone = targetType === 'user' && !names.has(targetId);
  // A snapshot run's id is the deadline it ran for, so it reads as a date
  const name = isGone ? i18n.t('admin.log.deletedAccount', { id: targetId }) : formatValue(targetId, names);
  return `${type} · ${name}`;
}

/** A snapshot's value as text: ids by name where we know it, dates in Sofia time. */
export function formatValue(value, names) {
  if (value === undefined || value === null) return '—';
  if (value === DELETED) return i18n.t('admin.log.erased');
  if (value === TEXT) return i18n.t('admin.log.text');
  if (value === CHANGED_TEXT) return i18n.t('admin.log.changedText');
  if (Array.isArray(value)) return value.length ? value.map((item) => formatValue(item, names)).join(', ') : '[]';
  if (typeof value === 'object') return formatResult(value);
  if (value === '') return '""';
  if (API_DATE.test(value)) return formatDate(value, { dateStyle: 'medium', timeStyle: 'short' });
  return names.get(value) ?? String(value);
}

// A result a deleted team had: "1 · Първо място · First place · order 2", not [object Object]
function formatResult({ place, awardBg, awardEn, order }) {
  const parts = [place, awardBg, awardEn].filter((part) => part !== null);
  // Entries from before the order was kept have none
  if (order !== undefined) parts.push(i18n.t('admin.log.order', { order }));
  return parts.join(' · ') || '—';
}

function flatten(snapshot, prefix = '') {
  const fields = Object.entries(snapshot ?? {}).map(([key, value]) =>
    value !== null && typeof value === 'object' && !Array.isArray(value)
      ? flatten(value, `${prefix}${key}.`)
      : { [prefix + key]: value },
  );
  return Object.assign({}, ...fields);
}

function nameIn(snapshot) {
  const name = snapshot?.name ?? snapshot?.nameBg ?? snapshot?.awardBg ?? snapshot?.awardEn;
  return name === DELETED ? undefined : name;
}
