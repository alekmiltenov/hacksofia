import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toEventSettings, toSponsors, toTracks } from '../api/adapters.js';
import { USE_MOCK_DATA } from '../api/client.js';
import { getEventSettings, getSponsors, getTracks } from '../api/hackathonApi.js';
import { EVENT, HEADLINE_SPONSOR, PARTNERS, SHOW_SPONSOR_STRIPS, SPONSORS } from '../config.js';
import { formatDate, localized } from '../i18n/format.js';

// The event facts admins can change. Without a backend it's the example data in config.js;
// with one it starts as placeholders and fills in from the API, loaded once for the whole site.
// refreshSettings() reads the settings again, after an admin changes one that visitors see.

function exampleContent(i18n) {
  const { calendar, venue, tracks } = EVENT;
  const [address, city] = [localized(venue, 'address'), localized(venue, 'city')];
  const month = formatDate(new Date(Date.UTC(calendar.year, calendar.month - 1, 15)), { month: 'long' });
  const monthYear = `${month[0].toUpperCase()}${month.slice(1)} ${calendar.year}`;
  return {
    ...toEventSettings({ themeBg: EVENT.themeBg, themeEn: EVENT.themeEn, prizeEuros: 1000 }),
    dates: monthYear.toUpperCase(),
    datesText: i18n.t('event.daysSoon', { month: monthYear }),
    calendar,
    venue: {
      name: venue.name,
      address: `${address}, ${city}`,
      full: `${venue.name}, ${address}, ${city}`,
      line: `${venue.name} · ${city}`,
      coordinates: venue.coordinates,
    },
    trackNames: tracks.map((name) => ({ nameBg: name })),
    headlineSponsor: { ...HEADLINE_SPONSOR, blurb: localized(HEADLINE_SPONSOR, 'blurb') },
    sponsors: SHOW_SPONSOR_STRIPS ? SPONSORS.map((s) => ({ ...s, name: localized(s, 'name') })) : [],
    partners: SHOW_SPONSOR_STRIPS ? PARTNERS.map((partner) => ({ name: localized(partner, 'name') })) : [],
  };
}

const EventContext = createContext(null);

export function EventContentProvider({ children }) {
  const { i18n } = useTranslation();
  const [loaded, setLoaded] = useState({ settings: {}, sponsors: [], tracks: [] });

  const load = useCallback((part, request) => {
    request()
      .then((raw) => setLoaded((old) => ({ ...old, [part]: raw })))
      .catch(() => {}); // a failed request leaves what was there (at first the placeholders) in place
  }, []);
  const refreshSettings = useCallback(() => load('settings', getEventSettings), [load]);

  useEffect(() => {
    if (USE_MOCK_DATA) return;
    refreshSettings();
    load('sponsors', getSponsors);
    load('tracks', getTracks);
  }, []);

  // Rebuilt on a language switch: dates, placeholders and bilingual fields all depend on the language
  const content = useMemo(
    () => ({
      ...(USE_MOCK_DATA
        ? exampleContent(i18n)
        : { ...toEventSettings(loaded.settings), ...toSponsors(loaded.sponsors), ...toTracks(loaded.tracks) }),
      refreshSettings,
    }),
    [loaded, i18n.language],
  );

  return <EventContext.Provider value={content}>{children}</EventContext.Provider>;
}

export function useEventContent() {
  return useContext(EventContext);
}
