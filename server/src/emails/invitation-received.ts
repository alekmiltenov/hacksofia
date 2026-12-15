import type { Locale } from '../generated/prisma/client.js';
import { authOrigin } from '../lib/auth-origin.js';
import { ACCOUNT_NOTE, renderEmail } from './layout.js';

export function getInvitationReceivedEmail(teamName: string, locale: Locale) {
  const { subject, ...parts } = {
    en: {
      subject: 'You were invited to a HackSofia team',
      label: 'INVITATION',
      heading: 'YOU’RE INVITED TO A TEAM',
      text: `The team “${teamName}” invited you to join. Accept or decline the invitation on your account page.`,
      button: 'SEE THE INVITATION',
    },
    bg: {
      subject: 'Покана за отбор в HackSofia',
      label: 'ПОКАНА',
      heading: 'КАНЯТ ТЕ В ОТБОР',
      text: `Отборът „${teamName}“ те кани да се присъединиш. Приеми или откажи поканата в профила си.`,
      button: 'КЪМ ПОКАНАТА',
    },
  }[locale];
  return {
    subject,
    ...renderEmail({
      locale,
      ...parts,
      url: `${authOrigin}/account`,
      note: ACCOUNT_NOTE[locale],
    }),
  };
}
