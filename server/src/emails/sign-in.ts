import type { Locale } from '../generated/prisma/client.js';
import { renderEmail } from './layout.js';

const texts = {
  en: {
    subject: 'Sign in to HackSofia',
    label: 'SIGN-IN LINK',
    heading: 'SIGN IN TO HACKSOFIA',
    text: 'Press the button to sign in. The link works once, for the next 15 minutes.',
    button: 'SIGN IN',
    copyHint: 'Button not working? Open this address:',
    note: 'Not expecting this email? You don’t need to do anything: nobody can sign in without the link.',
  },
  bg: {
    subject: 'Вход в HackSofia',
    label: 'ЛИНК ЗА ВХОД',
    heading: 'ВХОД В HACKSOFIA',
    text: 'Натисни бутона, за да влезеш. Линкът работи веднъж, през следващите 15 минути.',
    button: 'ВЛЕЗ',
    copyHint: 'Бутонът не работи? Отвори този адрес:',
    note: 'Този имейл не е за теб? Не прави нищо: без линка никой не може да влезе.',
  },
};

export function getSignInEmail(link: string, locale: Locale = 'en') {
  const { subject, ...parts } = texts[locale];
  return { subject, ...renderEmail({ locale, ...parts, url: link }) };
}
