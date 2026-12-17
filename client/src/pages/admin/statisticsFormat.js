import i18n from '../../i18n/i18n.js';

/** 45 → "45 s", 130 → "2 min 10 s". */
export function formatSeconds(total) {
  const seconds = Math.round(total);
  const minutes = Math.floor(seconds / 60);
  if (minutes === 0) return i18n.t('admin.statistics.seconds', { s: seconds });
  if (seconds % 60 === 0) return i18n.t('admin.statistics.minutes', { m: minutes });
  return i18n.t('admin.statistics.minutesSeconds', { m: minutes, s: seconds % 60 });
}

/** How many of all visitors: "66% of visitors". */
export function formatShare(count, visitors) {
  return i18n.t('admin.statistics.share', { percent: Math.round((count / visitors) * 100) });
}

/** "Bulgaria, Sofia" in the site's language; the city is English text from the API. */
export function placeName({ country, city }) {
  const countryName = country ? new Intl.DisplayNames(i18n.language, { type: 'region' }).of(country) : i18n.t('admin.statistics.places.unknown');
  return city ? `${countryName}, ${city}` : countryName;
}
