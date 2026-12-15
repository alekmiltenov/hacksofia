import type { Locale } from '../generated/prisma/client.js';
import { authOrigin } from '../lib/auth-origin.js';
import { ACCOUNT_NOTE, renderEmail } from './layout.js';

export function getTeamRemovalEmail(teamName: string, locale: Locale) {
  const { subject, ...parts } = {
    en: {
      subject: 'Your HackSofia team membership changed',
      label: 'TEAM',
      heading: 'YOU’RE OFF THE TEAM',
      text: `You were removed from the team “${teamName}”. You can create a team or join another one.`,
      button: 'SEE THE TEAMS',
    },
    bg: {
      subject: 'Промяна в отбора ти в HackSofia',
      label: 'ОТБОР',
      heading: 'ВЕЧЕ НЕ СИ В ОТБОРА',
      text: `Премахнаха те от отбора „${teamName}“. Можеш да създадеш свой отбор или да се присъединиш към друг.`,
      button: 'КЪМ ОТБОРИТЕ',
    },
  }[locale];
  return {
    subject,
    ...renderEmail({
      locale,
      ...parts,
      url: `${authOrigin}/teams`,
      note: ACCOUNT_NOTE[locale],
    }),
  };
}
