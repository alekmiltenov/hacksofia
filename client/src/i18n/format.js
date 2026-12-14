import i18n from './i18n.js';

// Dates, numbers and bilingual API fields in the active language.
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
  return new Intl.DateTimeFormat(LOCALES[i18n.language], { timeZone: 'Europe/Sofia', ...options }).formatRange(from, to);
}

export function formatNumber(value, options) {
  return new Intl.NumberFormat(LOCALES[i18n.language], options).format(value);
}

/** The API sends nameBg / nameEn pairs: localized(track, 'name'). Falls back to Bulgarian. */
export function localized(item, field) {
  return (i18n.language === 'en' && item[`${field}En`]) || item[`${field}Bg`];
}
