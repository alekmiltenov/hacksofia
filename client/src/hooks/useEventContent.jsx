import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toEventSettings, toSponsors } from '../api/adapters.js';
import { getEventSettings, getSponsors, getTracks } from '../api/hackathonApi.js';

// The event facts admins can change. They start as placeholders and fill in from the API, loaded once for the whole site.
// refreshSettings() reads the settings again, after an admin changes one that visitors see. It resolves to false when that failed.

const EventContext = createContext(null);

export function EventContentProvider({ children }) {
  const { i18n } = useTranslation();
  const [loaded, setLoaded] = useState({ settings: {}, sponsors: null, tracks: [] });

  const load = useCallback((part, request) => (
    request()
      .then((raw) => {
        setLoaded((old) => ({ ...old, [part]: raw }));
        return true;
      })
      .catch(() => false) // a failed request leaves what was there (at first the placeholders) in place
  ), []);
  const refreshSettings = useCallback(() => load('settings', getEventSettings), [load]);

  useEffect(() => {
    refreshSettings();
    load('sponsors', getSponsors);
    load('tracks', getTracks);
  }, []);

  // Rebuilt on a language switch: dates, placeholders and bilingual fields all depend on the language
  const content = useMemo(
    () => ({
      ...toEventSettings(loaded.settings),
      ...toSponsors(loaded.sponsors ?? []),
      hasNoSponsors: loaded.sponsors?.length === 0, // false until they are loaded
      trackNames: loaded.tracks, // the names in both languages, for localized()
      refreshSettings,
    }),
    [loaded, i18n.language],
  );

  return <EventContext.Provider value={content}>{children}</EventContext.Provider>;
}

export function useEventContent() {
  return useContext(EventContext);
}
