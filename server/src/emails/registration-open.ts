import type { Locale } from '../generated/prisma/client.js';
import { authOrigin } from '../lib/auth-origin.js';
import { renderEmail } from './layout.js';

const texts = {
  en: {
    subject: 'HackSofia registration is open',
    label: 'REGISTRATION',
    heading: 'REGISTRATION IS OPEN',
    text: 'You tried to sign up for HackSofia before registration was open. Now it is: go to the website and sign up with your email.',
    button: 'SIGN UP',
    note: 'You’re getting this email because this address was entered on the HackSofia website while registration wasn’t open. We won’t write to you about it again.',
  },
  bg: {
    subject: 'Записването за HackSofia е отворено',
    label: 'ЗАПИСВАНЕ',
    heading: 'ЗАПИСВАНЕТО Е ОТВОРЕНО',
    text: 'Опита да се запишеш за HackSofia, преди да отворим записването. Вече е отворено: влез в сайта и се запиши с имейла си.',
    button: 'ЗАПИШИ СЕ',
    note: 'Получаваш този имейл, защото адресът беше въведен в сайта на HackSofia, докато записването не беше отворено. Няма да ти пишем повече за това.',
  },
};

export function getRegistrationOpenEmail(locale: Locale) {
  const { subject, ...parts } = texts[locale];
  return {
    subject,
    ...renderEmail({ locale, ...parts, url: `${authOrigin}/#register` }),
  };
}
