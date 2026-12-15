// The settings form's values and the PATCH /api/admin/settings body (server/API.md). Form values have the API's
// field names: '' for an unset text, date or prize, a boolean for the two switches.

import { fromSofiaInput, toSofiaInput } from './sofiaTime.js';

export const DATE_FIELDS = ['registrationDeadline', 'startsAt', 'endsAt', 'mentorSelectionOpensAt', 'submissionDeadline'];
const TEXT_FIELDS = ['locationBg', 'locationEn', 'discordUrl', 'themeBg', 'themeEn', 'bannerBg', 'bannerEn'];
const FLAG_FIELDS = ['themeRevealed', 'leaderboardPublished'];

/** GET settings → form values. */
export function toForm(settings) {
  return Object.fromEntries([
    ...DATE_FIELDS.map((field) => [field, toSofiaInput(settings[field])]),
    ...TEXT_FIELDS.map((field) => [field, settings[field] ?? '']),
    ...FLAG_FIELDS.map((field) => [field, settings[field]]),
    ['prizeEuros', String(settings.prizeEuros ?? '')],
  ]);
}

/**
 * Only what differs from the stored settings (`saved`, as form values), ready to send.
 * A date Sofia doesn't have comes out as undefined, so the page can point at it instead of sending.
 */
export function getChanges(values, saved) {
  const before = toBody(saved);
  return Object.fromEntries(Object.entries(toBody(values)).filter(([field, value]) => value !== before[field]));
}

// An emptied text or date is sent as null, which clears it.
function toBody(values) {
  // Anything but digits goes to the API as typed, so it is refused instead of clearing the prize
  const prize = values.prizeEuros.trim();
  return Object.fromEntries([
    ...DATE_FIELDS.map((field) => [field, values[field] ? fromSofiaInput(values[field]) ?? undefined : null]),
    ...TEXT_FIELDS.map((field) => [field, values[field].trim() || null]),
    ...FLAG_FIELDS.map((field) => [field, values[field]]),
    ['prizeEuros', /^\d+$/.test(prize) ? Number(prize) : prize || null],
  ]);
}
