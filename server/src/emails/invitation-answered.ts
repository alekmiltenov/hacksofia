import type { Locale } from '../generated/prisma/client.js';
import { authOrigin } from '../lib/auth-origin.js';
import { ACCOUNT_NOTE, renderEmail } from './layout.js';

export function getInvitationAnsweredEmail(
  name: string,
  team: { id: string; name: string },
  isAccepted: boolean,
  locale: Locale,
) {
  const actor = name.trim() || (locale === 'en' ? 'A participant' : 'Участник');
  const { subject, ...parts } = {
    en: {
      accepted: {
        subject: 'Your HackSofia invitation was accepted',
        label: 'INVITATION',
        heading: 'YOUR TEAM GREW',
        text: `${actor} accepted the invitation and is now on the team “${team.name}”.`,
        button: 'OPEN THE TEAM',
      },
      declined: {
        subject: 'Your HackSofia invitation was declined',
        label: 'INVITATION',
        heading: 'INVITATION DECLINED',
        text: `${actor} declined the invitation to join the team “${team.name}”.`,
        button: 'OPEN THE TEAM',
      },
    },
    bg: {
      accepted: {
        subject: 'Поканата ти в HackSofia беше приета',
        label: 'ПОКАНА',
        heading: 'ОТБОРЪТ ТИ ПОРАСНА',
        text: `${actor} прие поканата и вече е в отбора „${team.name}“.`,
        button: 'КЪМ ОТБОРА',
      },
      declined: {
        subject: 'Поканата ти в HackSofia беше отказана',
        label: 'ПОКАНА',
        heading: 'ПОКАНАТА ТИ Е ОТКАЗАНА',
        text: `${actor} отказа поканата да се присъедини към отбора „${team.name}“.`,
        button: 'КЪМ ОТБОРА',
      },
    },
  }[locale][isAccepted ? 'accepted' : 'declined'];
  return {
    subject,
    ...renderEmail({
      locale,
      ...parts,
      url: `${authOrigin}/teams/${team.id}`,
      note: ACCOUNT_NOTE[locale],
    }),
  };
}
