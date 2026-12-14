// All event details and site copy live here.
// Change dates, venue, prizes, sponsors and colours in this one file.
// With a backend, the dates, venue, theme, tracks and sponsors come from the admin API instead
// (see hooks/useEventContent.jsx), and the values here are only the example data.

import paysafeLogo from './assets/sponsors/paysafe.webp';

export const EVENT = {
  name: 'HACKSOFIA',
  dates: 'FEBRUARY 2027',
  // The month the WHEN calendar flips to (month 1–12). Exact days aren't marked until they're set.
  calendar: { year: 2027, month: 2 },
  durationHours: 48,
  teamSize: { min: 2, max: 5 },
  prizes: '€1,000+',
  venue: {
    name: 'Capital Fort',
    address: '90 Tsarigradsko Shose',
    city: 'Sofia',
    coordinates: '42.65N 23.40E',
  },
  contactEmail: 'CONTACT EMAIL',
  // Shown as "THEME · TO BE REVEALED" until announced. Put the real theme here when it's public.
  theme: 'TO BE REVEALED',
  // Tracks: empty until announced. While empty, every track field is hidden (form, board, cards, filters).
  // Fill it, e.g. ['Fintech', 'AI', 'Civic tech', 'Open'], and they all come back.
  tracks: [],
};

// The short facts shown in the coloured band under the hero, under the WHEN calendar and WHERE map.
export const getFacts = ({ theme }) => [
  { label: 'FORMAT', value: `${EVENT.durationHours} HOURS` },
  { label: 'TEAMS', value: `${EVENT.teamSize.min}–${EVENT.teamSize.max} PEOPLE` },
  { label: 'PRIZES', value: EVENT.prizes },
  { label: 'THEME', value: theme },
];

// HOW IT WORKS, the five steps on the home page. `now: true` lights a step up (it's open / happening).
// `when` is the small line above each title: put real dates in as they're set.
export const getSteps = ({ dates, venue, themeRevealed, signUp, discordUrl }) => [
  { title: 'SIGN UP', text: 'Your name, email and phone. Takes a minute.', when: signUp.when, now: signUp.isOpen },
  {
    title: 'FIND A TEAM',
    text: `Start a team or join one. Teams are ${EVENT.teamSize.min}–${EVENT.teamSize.max} people.`,
    when: 'OPEN NOW',
    now: true,
    link: discordUrl && { href: discordUrl, label: 'Ask on Discord →' },
  },
  { title: 'THEME REVEAL', text: 'Everyone finds out what to build at the same moment.', when: themeRevealed ? 'REVEALED' : 'DATE TBA' },
  { title: `${EVENT.durationHours} HOURS`, text: `Build it, together${venue.name ? `, at ${venue.name}` : ''}.`, when: dates },
  { title: 'PITCH', text: `Show it on stage. ${EVENT.prizes} in prizes.`, when: 'LAST DAY' },
];

// FAQ on the home page, in this order (two columns on desktop). Answers are plain text.
export const FAQ = [
  { q: 'Who can join?', a: 'Students from grades 8–12 and university students.' },
  { q: 'How much does it cost?', a: `Nothing. ${EVENT.name === 'HACKSOFIA' ? 'HackSofia' : EVENT.name} is free.` },
  { q: 'Do I need a team to sign up?', a: 'No. Sign up on your own, then start a team or join one.' },
  { q: 'How big is a team?', a: `${EVENT.teamSize.min} to ${EVENT.teamSize.max} people.` },
  { q: 'What is the theme?', a: 'It gets revealed before the event, to everyone at the same time.' },
  { q: 'Where and when?', a: `${EVENT.venue.name}, ${EVENT.venue.address}, ${EVENT.venue.city}. ${EVENT.dates[0]}${EVENT.dates.slice(1).toLowerCase()}, exact days coming soon.` },
  // Add these once they're decided:
  // { q: 'What should I bring?', a: '…' },
  // { q: 'I am under 18. Do I need permission?', a: '…' },
];

// Lines that scroll in the tilted white strip under the hero.
export const getTicker = ({ dates, venue, theme, tracks }) => [
  `${EVENT.durationHours} HOURS`,
  venue.line.toUpperCase(),
  dates,
  `TEAMS OF ${EVENT.teamSize.min}–${EVENT.teamSize.max}`,
  `${EVENT.prizes} IN PRIZES`,
  tracks.length ? tracks.join(' · ').toUpperCase() : `THEME: ${theme}`,
];

// Headline sponsor. `logo` is an imported image from src/assets/sponsors/ (or a /public path).
// logoFills: true = the image is a full banner that fills the plate edge to edge;
//            false = a plain logo, shown centred on a white plate.
export const HEADLINE_SPONSOR = {
  name: 'Paysafe',
  logo: paysafeLogo,
  logoFills: true,
  blurb: 'Additional info about the sponsor.',
  url: '#',
};

// Set to false while only the headline sponsor is confirmed (hides both scrolling sponsor/partner strips).
// Flip to true when more sponsors and partners join. Example data only: a backend sends its own list.
export const SHOW_SPONSOR_STRIPS = false;

// Other sponsors scroll in a strip. `logo` is optional.
export const SPONSORS = [
  { name: 'SPONSOR LOGO', tier: 'GOLD' },
  { name: 'SPONSOR LOGO', tier: 'GOLD' },
  { name: 'SPONSOR LOGO', tier: 'SILVER' },
  { name: 'SPONSOR LOGO', tier: 'SILVER' },
  { name: 'SPONSOR LOGO', tier: 'SILVER' },
  { name: 'SPONSOR LOGO', tier: 'PARTNER' },
  { name: 'SPONSOR LOGO', tier: 'PARTNER' },
];
export const PARTNERS = ['COMMUNITY PARTNER', 'MEDIA PARTNER', 'UNIVERSITY', 'VENUE PARTNER', 'TOOLING PARTNER'];

// Colour themes for the "COLOUR" pane in the corner. The FIRST one is the site default.
// style:  'solid'    one accent colour everywhere
//         'gradient' 2–3 colours blended on big accent areas
//         'mono'     black and white only; colors[0] is the ink, the page is the other one (no hero flash).
//                    mix: 'pure'  = the whole page is one colour, the ink only draws text and lines
//                         'mixed' = some sections swap to the ink colour (see .mix-alt in HomePage.jsx)
export const THEMES = [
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
  { name: 'Pure white', style: 'mono', mix: 'pure', colors: ['#0B0B0B'] },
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

export const PHOTO_CREDIT = 'Hero photo: Deensel, CC BY 2.0, via Wikimedia Commons';
export const MAP_CREDIT = 'Map: © OpenStreetMap contributors (ODbL), © OpenMapTiles via OpenFreeMap, Natural Earth';
