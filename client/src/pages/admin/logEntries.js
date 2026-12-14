// What the log page reads out of the entries of GET /api/admin/log (server/API.md).

import { formatDate } from '../../i18n/format.js';
import i18n from '../../i18n/i18n.js';

const API_DATE = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/;

/** The before and after snapshots side by side. Nested objects (a team's project) become "project.title". */
export function diffFields(before, after) {
  const from = flatten(before);
  const to = flatten(after);
  const fields = [...new Set([...Object.keys(from), ...Object.keys(to)])].sort();
  return fields.map((field) => ({
    field,
    before: from[field],
    after: to[field],
    // A missing field and a null one are both "not set"
    isChanged: JSON.stringify(from[field] ?? null) !== JSON.stringify(to[field] ?? null),
  }));
}

/** id → name: the accounts and teams that exist now, then what snapshots call everything else. */
export function namesById(entries, users) {
  const names = new Map();
  for (const user of users) {
    if (user.name) names.set(user.id, user.name);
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
  // There is only one row of settings, so it needs no name
  return targetType === 'settings' ? type : `${type} · ${names.get(targetId) ?? targetId}`;
}

/** A snapshot's value as text: ids by name where we know it, dates in Sofia time. */
export function formatValue(value, names) {
  if (value === undefined || value === null) return '—';
  if (Array.isArray(value)) return value.length ? value.map((item) => formatValue(item, names)).join(', ') : '[]';
  if (value === '') return '""';
  if (API_DATE.test(value)) return formatDate(value, { dateStyle: 'medium', timeStyle: 'short' });
  return names.get(value) ?? String(value);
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
  return snapshot?.name ?? snapshot?.nameBg ?? snapshot?.awardBg;
}
