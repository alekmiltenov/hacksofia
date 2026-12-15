import type { Locale } from '../generated/prisma/client.js';
import { authOrigin } from '../lib/auth-origin.js';
import { ACCOUNT_NOTE, renderEmail } from './layout.js';

export function getJoinRequestEmail(
  team: { id: string; name: string },
  locale: Locale,
  status: 'pending' | 'accepted' | 'declined',
) {
  const { subject, ...parts } = {
    en: {
      pending: {
        subject: 'New HackSofia join request',
        label: 'JOIN REQUEST',
        heading: 'SOMEONE WANTS TO JOIN',
        text: `There’s a new request to join “${team.name}”. Accept or decline it on the team’s page.`,
        button: 'SEE THE REQUEST',
      },
      accepted: {
        subject: 'HackSofia join request accepted',
        label: 'JOIN REQUEST',
        heading: 'YOU’RE ON THE TEAM',
        text: `Your request to join “${team.name}” was accepted.`,
        button: 'OPEN THE TEAM',
      },
      declined: {
        subject: 'HackSofia join request declined',
        label: 'JOIN REQUEST',
        heading: 'NOT THIS TIME',
        text: `Your request to join “${team.name}” was declined. You can try another team or create your own.`,
        button: 'SEE THE TEAMS',
      },
    },
    bg: {
      pending: {
        subject: 'Нова заявка за присъединяване в HackSofia',
        label: 'ЗАЯВКА',
        heading: 'НЯКОЙ ИСКА В ОТБОРА ТИ',
        text: `Има нова заявка за присъединяване към „${team.name}“. Приеми я или я откажи на страницата на отбора.`,
        button: 'КЪМ ЗАЯВКАТА',
      },
      accepted: {
        subject: 'Заявката ти за присъединяване в HackSofia е приета',
        label: 'ЗАЯВКА',
        heading: 'ВЕЧЕ СИ В ОТБОРА',
        text: `Заявката ти за присъединяване към „${team.name}“ е приета.`,
        button: 'КЪМ ОТБОРА',
      },
      declined: {
        subject: 'Заявката ти за присъединяване в HackSofia е отказана',
        label: 'ЗАЯВКА',
        heading: 'ТОЗИ ПЪТ НЕ СТАНА',
        text: `Заявката ти за присъединяване към „${team.name}“ е отказана. Можеш да пробваш в друг отбор или да създадеш свой.`,
        button: 'КЪМ ОТБОРИТЕ',
      },
    },
  }[locale][status];
  return {
    subject,
    ...renderEmail({
      locale,
      ...parts,
      url:
        status === 'declined'
          ? `${authOrigin}/teams`
          : `${authOrigin}/teams/${team.id}`,
      note: ACCOUNT_NOTE[locale],
    }),
  };
}
