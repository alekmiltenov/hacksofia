import i18n from './i18n.js';

// Dates, numbers and API values in the active language.
// Components using these must call useTranslation(), so they re-render when the language changes.

const LOCALES = { bg: 'bg-BG', en: 'en-GB' };

export function formatDate(value, options = { dateStyle: 'long' }) {
  // An admin setting with no date yet is null, which Date would read as 1 January 1970
  const date = new Date(value ?? NaN);
  if (Number.isNaN(date.getTime())) return '';
  // The event is in person, so every date and deadline is shown in Sofia time
  return new Intl.DateTimeFormat(LOCALES[i18n.language], { timeZone: 'Europe/Sofia', ...options }).format(date);
}

/** Like formatDate, for two days of an event: "6 – 8 February 2027". */
export function formatDateRange(from, to, options = { dateStyle: 'long' }) {
  const start = new Date(from ?? NaN);
  const end = new Date(to ?? NaN);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '';
  return new Intl.DateTimeFormat(LOCALES[i18n.language], { timeZone: 'Europe/Sofia', ...options }).formatRange(start, end);
}

export function formatNumber(value, options) {
  return new Intl.NumberFormat(LOCALES[i18n.language], options).format(value);
}

/** The API sends nameBg / nameEn pairs: localized(track, 'name'). Falls back to the other language. */
export function localized(item, field) {
  const [own, other] = i18n.language === 'en' ? ['En', 'Bg'] : ['Bg', 'En'];
  return item[`${field}${own}`] || item[`${field}${other}`];
}

/** The language of what localized() returns when it fell back to the other one, for a lang attribute; nothing when it didn't. */
export function fallbackLang(item, field) {
  const [own, other] = i18n.language === 'en' ? ['En', 'bg'] : ['Bg', 'en'];
  return item[`${field}${own}`] ? undefined : other;
}

/** The message for a stable backend error code: `error.code`, or one of `error.fields`. */
export function errorMessage(code) {
  return i18n.t([`errors.${code}`, 'errors.unknown']);
}

/** For a failure about someone else, such as the person a leader invites: "You’re already in a team" would be wrong. */
export function personErrorMessage(code) {
  return errorMessage(code === 'already_in_team' ? 'person_in_team' : code);
}

/** A new account has no name until the profile is filled in. */
export function personName(person) {
  return person.name || i18n.t('common.unnamed');
}

/** A skill key from the API. */
export function skillName(skill) {
  return skill && i18n.t(`skills.${skill}`);
}

/** A grade from the API: '8'–'12' are school grades, 'uni1'–'uni6' university years (AGENTS.md §6). */
export function gradeName(grade) {
  if (!grade) return '';
  return grade.startsWith('uni') ? i18n.t('grades.university', { year: grade.slice(3) }) : i18n.t('grades.school', { grade });
}
