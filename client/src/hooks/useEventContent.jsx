import { createContext, useContext, useEffect, useState } from 'react';
import { toEventSettings } from '../api/adapters.js';
import { USE_MOCK_DATA } from '../api/client.js';
import { getEventSettings, getSponsors, getTracks } from '../api/hackathonApi.js';
import { EVENT, HEADLINE_SPONSOR, PARTNERS, SHOW_SPONSOR_STRIPS, SPONSORS } from '../config.js';

// The event facts admins can change. Without a backend it's the example data in config.js;
// with one it starts as placeholders and fills in from the API, loaded once for the whole site.

const EXAMPLE = {
  dates: EVENT.dates,
  datesText: `${EVENT.dates[0]}${EVENT.dates.slice(1).toLowerCase()}, exact days coming soon`,
  calendar: EVENT.calendar,
  venue: {
    name: EVENT.venue.name,
    address: `${EVENT.venue.address}, ${EVENT.venue.city}`,
    full: `${EVENT.venue.name}, ${EVENT.venue.address}, ${EVENT.venue.city}`,
    line: `${EVENT.venue.name} · ${EVENT.venue.city}`,
    coordinates: EVENT.venue.coordinates,
  },
  theme: EVENT.theme,
  themeRevealed: false,
  signUp: { isOpen: true, when: 'OPEN NOW' },
  discordUrl: null,
  banner: null,
  leaderboardPublished: false,
  tracks: EVENT.tracks,
  trackNames: EVENT.tracks.map((name) => ({ nameBg: name })),
  headlineSponsor: HEADLINE_SPONSOR,
  sponsors: SHOW_SPONSOR_STRIPS ? SPONSORS : [],
  partners: SHOW_SPONSOR_STRIPS ? PARTNERS : [],
};
const UNSET = { ...toEventSettings({}), tracks: [], trackNames: [], headlineSponsor: null, sponsors: [], partners: [] };

const EventContext = createContext(EXAMPLE);

export function EventContentProvider({ children }) {
  const [content, setContent] = useState(USE_MOCK_DATA ? EXAMPLE : UNSET);

  useEffect(() => {
    if (USE_MOCK_DATA) return;
    [getEventSettings, getSponsors, getTracks].forEach((load) => {
      load()
        .then((part) => setContent((old) => ({ ...old, ...part })))
        .catch(() => {}); // a failed request leaves its placeholders in place
    });
  }, []);

  return <EventContext.Provider value={content}>{children}</EventContext.Provider>;
}

export function useEventContent() {
  return useContext(EventContext);
}
