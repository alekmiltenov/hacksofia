// The event details that aren't admin settings, and the colour themes. The site's text is in src/i18n/*.json.
// The dates, venue, theme, prize, tracks and the other sponsors shown on the site come from the admin API (see hooks/useEventContent.jsx).

import paysafeLogo from './assets/sponsors/paysafe.webp';
import { formatNumber, localized } from './i18n/format.js';

export const EVENT = {
  name: 'HACKSOFIA',
  durationHours: 48,
  teamSize: { min: 2, max: 5 },
  // For the drawn map, and the coordinates next to the venue
  venue: {
    name: 'Capital Fort',
    addressBg: 'бул. „Цариградско шосе“ 90',
    addressEn: '90 Tsarigradsko Shose',
    cityBg: 'София',
    cityEn: 'Sofia',
    coordinates: '42.65N 23.40E',
  },
  contactEmail: 'support@hacksofia.com',
};

// The big card in the sponsors section. The logo is a banner that fills the plate (16:7).
export const HEADLINE_SPONSOR = { name: 'Paysafe', logo: paysafeLogo };

const prizes = (prizeEuros, t) => t('event.prizes', { amount: formatNumber(prizeEuros) });

// The short facts shown in the coloured band under the hero, under the WHEN calendar and WHERE map.
export const getFacts = ({ theme, prizeEuros }, t) => [
  { id: 'format', label: t('facts.format'), value: t('event.hours', { count: EVENT.durationHours }) },
  { id: 'teams', label: t('facts.teams'), value: t('event.teamSize', EVENT.teamSize) },
  ...(prizeEuros ? [{ id: 'prizes', label: t('facts.prizes'), value: prizes(prizeEuros, t) }] : []),
  { id: 'theme', label: t('facts.theme'), value: theme },
];

// HOW IT WORKS, the five steps on the home page. `now: true` lights a step up (it's open / happening).
// `when` is the small line above each title: put real dates in as they're set.
export const getSteps = ({ dates, venue, themeRevealed, signUp, discordUrl, prizeEuros }, t) => [
  { title: t('how.signUpTitle'), text: t('how.signUpText'), when: signUp.when, now: signUp.isOpen },
  {
    title: t('how.teamTitle'),
    text: t('how.teamText', EVENT.teamSize),
    when: t('event.openNow'),
    now: true,
    link: discordUrl && { href: discordUrl, label: t('how.discord') },
  },
  { title: t('how.themeTitle'), text: t('how.themeText'), when: themeRevealed ? t('how.themeRevealed') : t('event.dateTba').toUpperCase() },
  {
    title: t('event.hours', { count: EVENT.durationHours }),
    text: venue.name ? t('how.buildTextAt', { venue: venue.name }) : t('how.buildText'),
    when: dates,
  },
  { title: t('how.pitchTitle'), text: prizeEuros ? t('how.pitchText', { prizes: prizes(prizeEuros, t) }) : t('how.pitchTextNoPrize'), when: t('how.lastDay') },
];

// FAQ in the footer, in this order (two columns on desktop). Answers are plain text.
export const getFaq = ({ venue, datesText }, t) => [
  { q: t('faq.whoQuestion'), a: t('faq.whoAnswer') },
  { q: t('faq.costQuestion'), a: t('faq.costAnswer') },
  { q: t('faq.soloQuestion'), a: t('faq.soloAnswer') },
  { q: t('faq.sizeQuestion'), a: t('faq.sizeAnswer', EVENT.teamSize) },
  { q: t('faq.themeQuestion'), a: t('faq.themeAnswer') },
  { q: t('faq.whereQuestion'), a: t('faq.whereAnswer', { venue: venue.full, dates: datesText }) },
  // Add these once they're decided: what to bring, whether under-18s need a parent's permission.
];

// Lines that scroll in the tilted white strip under the hero.
export const getTicker = ({ dates, venue, theme, trackNames, prizeEuros }, t) => [
  t('event.hours', { count: EVENT.durationHours }),
  venue.line.toUpperCase(),
  dates,
  t('ticker.teams', EVENT.teamSize),
  ...(prizeEuros ? [t('ticker.prizes', { prizes: prizes(prizeEuros, t) })] : []),
  t('ticker.theme', { theme }),
  ...(trackNames.length ? [trackNames.map((track) => localized(track, 'name')).join(' · ').toUpperCase()] : []),
];

// Colour themes for the "COLOUR" pane in the corner. The FIRST one is the site default.
// style:  'solid'    one accent colour everywhere
//         'gradient' 2–3 colours blended on big accent areas
//         'mono'     black and white only; colors[0] is the ink, the page is the other one (no hero flash).
//                    mix: 'pure'  = the whole page is one colour, the ink only draws text and lines
//                         'mixed' = some sections swap to the ink colour (see .mix-alt in HomePage.jsx)
export const THEMES = [
  { name: 'Pure white', style: 'mono', mix: 'pure', colors: ['#0B0B0B'] },

  { name: 'Yellow', style: 'solid', colors: ['#F5C518'] },
  { name: 'Orange', style: 'solid', colors: ['#FF5A1F'] },
  { name: 'Mint', style: 'solid', colors: ['#3DF5B4'] },
  { name: 'Blue', style: 'solid', colors: ['#6680FF'] },
  { name: 'Red', style: 'solid', colors: ['#FF3B30'] },
  { name: 'Lime', style: 'solid', colors: ['#C6FF3D'] },
  { name: 'Cyan', style: 'solid', colors: ['#2EE6FF'] },
  { name: 'Bone', style: 'solid', colors: ['#F2EFE6'] },

  { name: 'Sunrise', style: 'gradient', colors: ['#F5C518', '#FF5A1F'] },
  { name: 'Acid', style: 'gradient', colors: ['#C6FF3D', '#3DF5B4'] },
  { name: 'Ice', style: 'gradient', colors: ['#3DF5B4', '#4D6BFF'] },
  { name: 'Citrus', style: 'gradient', colors: ['#F5C518', '#C6FF3D'] },
  { name: 'Ember', style: 'gradient', colors: ['#FF3B30', '#FF5A1F', '#F5C518'] },
  { name: 'Lagoon', style: 'gradient', colors: ['#2EE6FF', '#3DF5B4', '#C6FF3D'] },
  { name: 'Signal', style: 'gradient', colors: ['#F5C518', '#3DF5B4', '#4D6BFF'] },
  { name: 'Heat', style: 'gradient', colors: ['#F5C518', '#FF5A1F', '#FF3B30'] },

  { name: 'Pure black', style: 'mono', mix: 'pure', colors: ['#F2F2F2'] },
  { name: 'Black with white', style: 'mono', mix: 'mixed', colors: ['#F2F2F2'] },
  { name: 'White with black', style: 'mono', mix: 'mixed', colors: ['#0B0B0B'] },
];

// Hero animation settings.
export const HERO = {
  flashEverySeconds: 6, // how often the hero flashes and swaps ink and paper
  invertedForMs: 1500, // how long the swapped colours stay before flashing back
};
