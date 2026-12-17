import { readFileSync } from 'node:fs';
import type { Settings } from '../generated/prisma/client.js';
import { authOrigin } from './auth-origin.js';

type Language = 'en' | 'bg';
type Texts = Record<'meta' | 'event' | 'how' | 'faq', Record<string, string>>;
type EventSettings = Pick<
  Settings,
  'startsAt' | 'endsAt' | 'locationBg' | 'locationEn' | 'prizeEuros'
>;

const HOURS = 48;
const TEAM_SIZE = { min: 2, max: 5 };
const DATE_LOCALES = { en: 'en-GB', bg: 'bg-BG' };
const PATHS = { en: '/', bg: '/bg' };
const texts = { en: readTexts('en'), bg: readTexts('bg') };

// Most AI crawlers don't run JavaScript. They get the main facts and the FAQ in
// the page itself, in the words the site uses. React replaces all of #root when
// it starts, and until then global.css hides .plain-page.
export function addHomePageText(
  html: string,
  language: Language,
  settings: EventSettings,
) {
  const { description } = texts[language].meta;
  const content = getContent(language, settings);
  const data = getStructuredData(language, settings, content.questions);
  const head = `
    <link rel="canonical" href="${authOrigin}${PATHS[language]}" />
    <link rel="alternate" hreflang="en" href="${authOrigin}${PATHS.en}" />
    <link rel="alternate" hreflang="bg" href="${authOrigin}${PATHS.bg}" />
    <link rel="alternate" hreflang="x-default" href="${authOrigin}${PATHS.en}" />
    <script type="application/ld+json">${toScriptJson(data)}</script>
  </head>`;

  // Functions, because a $ in a replacement string has a meaning of its own.
  return html
    .replace('<html lang="en"', () => `<html lang="${language}"`)
    .replace(/(?<=<meta name="description" content=")[^"]*/, () =>
      escapeHtml(description),
    )
    .replace('</head>', () => head)
    .replace(
      '<div id="root"></div>',
      () => `<div id="root">${getBody(language, content)}</div>`,
    );
}

function getContent(language: Language, settings: EventSettings) {
  const { event, how, faq } = texts[language];
  const { prizeEuros } = settings;
  const venue = getVenue(language, settings);
  const prizes =
    prizeEuros &&
    fill(event.prizes, {
      amount: prizeEuros.toLocaleString(DATE_LOCALES[language]),
    });
  const values = {
    ...TEAM_SIZE,
    prizes,
    venue: venue ?? event.venueTba,
    dates: getDates(language, settings) ?? event.dateTba,
  };
  const steps = [
    [how.signUpTitle, how.signUpText],
    [how.teamTitle, how.teamText],
    [how.themeTitle, how.themeText],
    [
      fill(event.hours_other, { count: HOURS }),
      venue ? how.buildTextAt : how.buildText,
    ],
    [how.pitchTitle, prizes ? how.pitchText : how.pitchTextNoPrize],
  ];
  // faq has a whoQuestion and a whoAnswer, and so on
  const questions = Object.keys(faq)
    .filter((key) => key.endsWith('Question'))
    .map((key) => [faq[key], faq[key.replace('Question', 'Answer')]]);
  const fillAll = (pairs: string[][]) =>
    pairs.map(([title, text]) => ({ title, text: fill(text, values) }));
  return { steps: fillAll(steps), questions: fillAll(questions) };
}

function getBody(
  language: Language,
  { steps, questions }: ReturnType<typeof getContent>,
) {
  const { meta, how, faq } = texts[language];
  const list = (items: { title: string; text: string }[]) =>
    items
      .map(
        ({ title, text }) =>
          `<h3>${escapeHtml(title)}</h3><p>${escapeHtml(text)}</p>`,
      )
      .join('');
  return (
    `<main class="plain-page container section"><h1>HackSofia</h1>` +
    `<p>${escapeHtml(meta.description)}</p>` +
    `<h2>${escapeHtml(how.title)}</h2>${list(steps)}` +
    `<h2>${escapeHtml(faq.title)}</h2>${list(questions)}` +
    `<p><a href="/">English</a> · <a href="/bg">Български</a></p></main>`
  );
}

function getStructuredData(
  language: Language,
  settings: EventSettings,
  questions: { title: string; text: string }[],
) {
  const { description } = texts[language].meta;
  const { startsAt, endsAt } = settings;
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
      name: getVenue(language, settings) ?? undefined,
      address: {
        '@type': 'PostalAddress',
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

function getVenue(language: Language, settings: EventSettings) {
  const { locationBg, locationEn } = settings;
  return language === 'bg'
    ? locationBg || locationEn
    : locationEn || locationBg;
}

function getDates(language: Language, { startsAt, endsAt }: EventSettings) {
  if (!startsAt) return null;
  const format = new Intl.DateTimeFormat(DATE_LOCALES[language], {
    dateStyle: 'long',
    timeZone: 'Europe/Sofia',
  });
  return endsAt
    ? format.formatRange(startsAt, endsAt)
    : format.format(startsAt);
}

// YYYY-MM-DD, as Swedish dates are written
function getSofiaDate(time: Date) {
  return time.toLocaleDateString('sv-SE', { timeZone: 'Europe/Sofia' });
}

function readTexts(language: Language) {
  const file = new URL(
    `../../../client/src/i18n/${language}.json`,
    import.meta.url,
  );
  return JSON.parse(readFileSync(file, 'utf8')) as Texts;
}

function fill(text: string, values: Record<string, string | number | null>) {
  return text.replace(/\{\{(\w+)\}\}/g, (_, key: string) =>
    String(values[key]),
  );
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
