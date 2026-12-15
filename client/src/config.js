// All event details live here.
// Change dates, venue, prizes, sponsors and colours in this one file. The site's text is in src/i18n/*.json;
// example data that differs by language has a Bg and an En field.
// With a backend, the dates, venue, theme, tracks and sponsors come from the admin API instead
// (see hooks/useEventContent.jsx), and the values here are only the example data.

import paysafeLogo from './assets/sponsors/paysafe.webp';
import { formatNumber, localized } from './i18n/format.js';

export const EVENT = {
  name: 'HACKSOFIA',
  // The event month (month 1–12): the date shown on the site and the page the WHEN calendar flips to.
  // Exact days aren't marked until they're set.
  calendar: { year: 2027, month: 2 },
  durationHours: 48,
  teamSize: { min: 2, max: 5 },
  prizes: 1000, // euros, shown as "1000+"
  venue: {
    name: 'Capital Fort',
    addressBg: 'бул. „Цариградско шосе“ 90',
    addressEn: '90 Tsarigradsko Shose',
    cityBg: 'София',
    cityEn: 'Sofia',
    coordinates: '42.65N 23.40E',
  },
  contactEmail: '', // still to fill in; a placeholder is shown until then
  // The theme stays hidden until announced. Put the real one here when it's public.
  themeBg: '',
  themeEn: '',
  // Tracks: empty until announced. While empty, every track field is hidden (form, board, cards, filters).
  // Fill it, e.g. ['Fintech', 'AI', 'Civic tech', 'Open'], and they all come back.
  tracks: [],
};

const prizes = (t) => t('event.prizes', { amount: formatNumber(EVENT.prizes) });

// The short facts shown in the coloured band under the hero, under the WHEN calendar and WHERE map.
export const getFacts = ({ theme }, t) => [
  { id: 'format', label: t('facts.format'), value: t('event.hours', { count: EVENT.durationHours }) },
  { id: 'teams', label: t('facts.teams'), value: t('event.teamSize', EVENT.teamSize) },
  { id: 'prizes', label: t('facts.prizes'), value: prizes(t) },
  { id: 'theme', label: t('facts.theme'), value: theme },
];

// HOW IT WORKS, the five steps on the home page. `now: true` lights a step up (it's open / happening).
// `when` is the small line above each title: put real dates in as they're set.
export const getSteps = ({ dates, venue, themeRevealed, signUp, discordUrl }, t) => [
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
  { title: t('how.pitchTitle'), text: t('how.pitchText', { prizes: prizes(t) }), when: t('how.lastDay') },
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
export const getTicker = ({ dates, venue, theme, trackNames }, t) => [
  t('event.hours', { count: EVENT.durationHours }),
  venue.line.toUpperCase(),
  dates,
  t('ticker.teams', EVENT.teamSize),
  t('ticker.prizes', { prizes: prizes(t) }),
  trackNames.length ? trackNames.map((track) => localized(track, 'name')).join(' · ').toUpperCase() : t('ticker.theme', { theme }),
];

// Headline sponsor. `logo` is an imported image from src/assets/sponsors/ (or a /public path).
// logoFills: true = the image is a full banner that fills the plate edge to edge;
//            false = a plain logo, shown centred on a white plate.
export const HEADLINE_SPONSOR = {
  name: 'Paysafe',
  logo: paysafeLogo,
  logoFills: true,
  blurbBg: 'Допълнителна информация за спонсора.',
  blurbEn: 'Additional info about the sponsor.',
  url: '#',
};

// Set to false while only the headline sponsor is confirmed (hides both scrolling sponsor/partner strips).
// Flip to true when more sponsors and partners join. Example data only: a backend sends its own list.
export const SHOW_SPONSOR_STRIPS = false;

// Other sponsors scroll in a strip. `logo` is optional.
const sponsorPlaceholder = (tier) => ({ nameBg: 'ЛОГО НА СПОНСОР', nameEn: 'SPONSOR LOGO', tier });
export const SPONSORS = ['GOLD', 'GOLD', 'SILVER', 'SILVER', 'SILVER', 'PARTNER', 'PARTNER'].map(sponsorPlaceholder);
export const PARTNERS = [
  { nameBg: 'ПАРТНЬОР ОТ ОБЩНОСТТА', nameEn: 'COMMUNITY PARTNER' },
  { nameBg: 'МЕДИЕН ПАРТНЬОР', nameEn: 'MEDIA PARTNER' },
  { nameBg: 'УНИВЕРСИТЕТ', nameEn: 'UNIVERSITY' },
  { nameBg: 'ПАРТНЬОР ЗА ЛОКАЦИЯТА', nameEn: 'VENUE PARTNER' },
  { nameBg: 'ТЕХНОЛОГИЧЕН ПАРТНЬОР', nameEn: 'TOOLING PARTNER' },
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
  { name: 'Blue', style: 'solid', colors: ['#4D6BFF'] },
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

// Seconds for an animated gradient to flow from one end to the other (and the same back).
export const GRADIENT_FLOW_SECONDS = 7;

// Hero animation settings.
export const HERO = {
  flashEverySeconds: 6, // how often the hero flashes and swaps ink and paper
  invertedForMs: 1500, // how long the swapped colours stay before flashing back
};
