import i18n from './i18n.js';

// Dates, numbers and bilingual API fields in the active language.
// Components using these must call useTranslation(), so they re-render when the language changes.

const LOCALES = { bg: 'bg-BG', en: 'en-GB' };

export function formatDate(value, options = { dateStyle: 'long' }) {
  // The event is in person, so every date and deadline is shown in Sofia time
  return new Intl.DateTimeFormat(LOCALES[i18n.language], { timeZone: 'Europe/Sofia', ...options }).format(new Date(value));
}

export function formatNumber(value, options) {
  return new Intl.NumberFormat(LOCALES[i18n.language], options).format(value);
}

/** The API sends nameBg / nameEn pairs: localized(track, 'name'). Falls back to Bulgarian. */
export function localized(item, field) {
  return (i18n.language === 'en' && item[`${field}En`]) || item[`${field}Bg`];
}
