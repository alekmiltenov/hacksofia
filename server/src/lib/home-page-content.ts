import { readFileSync } from 'node:fs';
import type { Settings } from '../generated/prisma/client.js';

export type Language = 'en' | 'bg';
export type EventSettings = Pick<
  Settings,
  | 'signUpsOpen'
  | 'registrationDeadline'
  | 'startsAt'
  | 'endsAt'
  | 'locationBg'
  | 'locationEn'
  | 'prizeEuros'
>;
type Texts = Record<'meta' | 'event' | 'how' | 'faq', Record<string, string>>;
export type HomePageContent = ReturnType<typeof getHomePageContent>;

// As in client/src/config.js
const HOURS = 48;
const TEAM_SIZE = { min: 2, max: 5 };
const DATE_LOCALES = { en: 'en-GB', bg: 'bg-BG' };
const texts = { en: readTexts('en'), bg: readTexts('bg') };

// The home page in words: the site's own texts, filled in as the site does it.
export function getHomePageContent(
  language: Language,
  settings: EventSettings,
) {
  const { meta, event, how, faq } = texts[language];
  const { prizeEuros } = settings;
  const location = getLocation(language, settings);
  const prizes =
    prizeEuros &&
    fill(event.prizes, {
      amount: prizeEuros.toLocaleString(DATE_LOCALES[language]),
    });
  const sizes = (text: string) => fill(text, TEAM_SIZE);
  // faq has a whoQuestion and a whoAnswer, and so on
  const questions = Object.keys(faq)
    .filter((key) => key.endsWith('Question'))
    .map((key) => ({
      title: faq[key],
      text: fill(faq[key.replace('Question', 'Answer')], {
        ...TEAM_SIZE,
        venue: location?.full ?? event.venueTba,
        dates: getDates(language, settings) ?? event.dateTba,
      }),
    }));
  return {
    description: meta.description,
    location,
    stepsTitle: how.title,
    steps: [
      {
        title: `${how.signUpTitle} (${getSignUpStatus(language, settings)})`,
        text: how.signUpText,
      },
      { title: how.teamTitle, text: sizes(how.teamText) },
      { title: how.themeTitle, text: how.themeText },
      {
        title: fill(event.hours_other, { count: HOURS }),
        text: location
          ? fill(how.buildTextAt, { venue: location.name })
          : how.buildText,
      },
      {
        title: how.pitchTitle,
        text: prizes ? fill(how.pitchText, { prizes }) : how.pitchTextNoPrize,
      },
    ],
    questionsTitle: faq.title,
    questions,
  };
}

// One line such as "Venue name, street, city": the first part is the name.
function getLocation(language: Language, settings: EventSettings) {
  const { locationBg, locationEn } = settings;
  const full =
    language === 'bg' ? locationBg || locationEn : locationEn || locationBg;
  if (!full) return null;
  const [name, ...address] = full.split(',');
  return { full, name: name.trim(), address: address.join(',').trim() };
}

function getSignUpStatus(language: Language, settings: EventSettings) {
  const { event } = texts[language];
  const { signUpsOpen, registrationDeadline: deadline } = settings;
  if (!signUpsOpen) return event.notOpen;
  if (!deadline) return event.openNow;
  if (deadline <= new Date()) return event.closed;
  const date = deadline.toLocaleDateString(DATE_LOCALES[language], {
    day: 'numeric',
    month: 'long',
    timeZone: 'Europe/Sofia',
  });
  return fill(event.openUntil, { date });
}

function getDates(language: Language, { startsAt, endsAt }: EventSettings) {
  if (!startsAt) return null;
  const format = new Intl.DateTimeFormat(DATE_LOCALES[language], {
    dateStyle: 'long',
    timeZone: 'Europe/Sofia',
  });
  return endsAt
    ? format.formatRange(startsAt, endsAt).replace('–', '-')
    : format.format(startsAt);
}

function readTexts(language: Language) {
  const file = new URL(
    `../../../client/src/i18n/${language}.json`,
    import.meta.url,
  );
  return JSON.parse(readFileSync(file, 'utf8')) as Texts;
}

function fill(text: string, values: Record<string, string | number>) {
  return text.replace(/\{\{(\w+)\}\}/g, (_, key: string) =>
    String(values[key]),
  );
}
