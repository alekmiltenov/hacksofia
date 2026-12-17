import { authOrigin } from './auth-origin.js';
import {
  getHomePageContent,
  type EventSettings,
  type HomePageContent,
  type Language,
} from './home-page-content.js';

const ADDRESSES = { en: `${authOrigin}/`, bg: `${authOrigin}/bg` };

// Most AI crawlers don't run JavaScript. They get the main facts and the FAQ in
// the page itself. React replaces all of #root when it starts, and until then
// global.css hides .plain-page.
export function addHomePageText(
  html: string,
  language: Language,
  settings: EventSettings,
) {
  const content = getHomePageContent(language, settings);
  const data = getStructuredData(language, settings, content);
  const head = `
    <link rel="canonical" href="${ADDRESSES[language]}" />
    <link rel="alternate" hreflang="en" href="${ADDRESSES.en}" />
    <link rel="alternate" hreflang="bg" href="${ADDRESSES.bg}" />
    <link rel="alternate" hreflang="x-default" href="${ADDRESSES.en}" />
    <script type="application/ld+json">${toScriptJson(data)}</script>
  </head>`;

  // Functions, because a $ in a replacement string has a meaning of its own.
  return html
    .replace('<html lang="en"', () => `<html lang="${language}"`)
    .replace(/(?<=<meta name="description" content=")[^"]*/, () =>
      escapeHtml(content.description),
    )
    .replace('</head>', () => head)
    .replace(
      '<div id="root"></div>',
      () => `<div id="root">${getBody(content)}</div>`,
    );
}

function getBody(content: HomePageContent) {
  const list = (items: HomePageContent['steps']) =>
    items
      .map(
        ({ title, text }) =>
          `<h3>${escapeHtml(title)}</h3><p>${escapeHtml(text)}</p>`,
      )
      .join('');
  return (
    `<main class="plain-page container section"><h1>HackSofia</h1>` +
    `<p>${escapeHtml(content.description)}</p>` +
    `<h2>${escapeHtml(content.stepsTitle)}</h2>${list(content.steps)}` +
    `<h2>${escapeHtml(content.questionsTitle)}</h2>${list(content.questions)}` +
    `<p><a href="/">English</a> · <a href="/bg">Български</a></p></main>`
  );
}

function getStructuredData(
  language: Language,
  { startsAt, endsAt }: EventSettings,
  { description, location, questions }: HomePageContent,
) {
  const organizer = {
    '@type': 'Organization',
    name: 'HackSofia',
    url: authOrigin,
    logo: `${authOrigin}/apple-touch-icon.png`,
  };
  const event = startsAt && {
    '@type': 'Event',
    name: `HackSofia ${getSofiaDate(startsAt).slice(0, 4)}`,
    description,
    startDate: getSofiaDate(startsAt),
    endDate: endsAt ? getSofiaDate(endsAt) : undefined,
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    eventStatus: 'https://schema.org/EventScheduled',
    location: {
      '@type': 'Place',
      name: location?.name,
      address: {
        '@type': 'PostalAddress',
        streetAddress: location?.address || undefined,
        addressLocality: 'Sofia',
        addressCountry: 'BG',
      },
    },
    image: `${authOrigin}/og-image.png`,
    isAccessibleForFree: true,
    organizer,
  };
  const faqPage = {
    '@type': 'FAQPage',
    inLanguage: language,
    mainEntity: questions.map(({ title, text }) => ({
      '@type': 'Question',
      name: title,
      acceptedAnswer: { '@type': 'Answer', text },
    })),
  };
  return {
    '@context': 'https://schema.org',
    '@graph': [organizer, ...(event ? [event] : []), faqPage],
  };
}

// YYYY-MM-DD, as Swedish dates are written
function getSofiaDate(time: Date) {
  return time.toLocaleDateString('sv-SE', { timeZone: 'Europe/Sofia' });
}

function escapeHtml(text: string) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('"', '&quot;');
}

// Without <, a text can't close the script tag.
function toScriptJson(data: object) {
  return JSON.stringify(data).replaceAll('<', '\\u003c');
}
