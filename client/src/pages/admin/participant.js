// The admin edit form for one participant: the profile rules come from the account page (../account/profile.js),
// plus what only admins can change (server/API.md, PATCH /api/admin/users/:id).

import { toForm, toProfileBody, validateProfile } from '../account/profile.js';

const MAX_EMAIL_LENGTH = 254;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** GET /admin/users user → form values. `user` rides along, so the form can compare with what's saved. */
export function toParticipantForm(user) {
  return { ...toForm(user), email: user.email, avatar: user.avatar, locale: user.locale, user };
}

/** The server stores addresses trimmed and lowercased. */
export function isEmailChanged(values) {
  return normalizeEmail(values.email) !== values.user.email;
}

/**
 * Only what the admin changed, as a PATCH body. The API checks just the fields it gets, so an incomplete
 * profile can still get a new email, and an unchanged admin email isn't sent (that needs the master admin).
 */
export function toChanges(values) {
  const { user } = values;
  // toForm picks the profile fields out of the values, so both sides go through the same trimming
  const before = toProfileBody(toForm(user));
  const after = toProfileBody(toForm(values));
  const changes = {};
  for (const field of Object.keys(after)) {
    if (JSON.stringify(after[field]) !== JSON.stringify(before[field])) changes[field] = after[field];
  }
  if (isEmailChanged(values)) changes.email = normalizeEmail(values.email);
  if (values.avatar === null && user.avatar !== null) changes.avatar = null;
  if (values.locale !== user.locale) changes.locale = values.locale;
  return changes;
}

/** { field: code } for the changed fields that break the profile form's rules. */
export function validateChanges(values, changes) {
  const errors = Object.fromEntries(Object.entries(validateProfile(toForm(values))).filter(([field]) => field in changes));
  if (changes.email === '') errors.email = 'required';
  else if (changes.email && (changes.email.length > MAX_EMAIL_LENGTH || !EMAIL_RE.test(changes.email))) errors.email = 'invalid';
  return errors;
}

function normalizeEmail(email) {
  return email.trim().toLowerCase();
}
