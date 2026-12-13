export function getInvitationAnsweredEmail(
  name: string,
  teamName: string,
  isAccepted: boolean,
  locale: string,
) {
  const actor = name.trim() || (locale === 'en' ? 'A participant' : 'Участник');
  if (locale === 'en') {
    return isAccepted
      ? {
          subject: 'Your HackSofia invitation was accepted',
          text: `${actor} accepted the invitation and joined the team "${teamName}".`,
        }
      : {
          subject: 'Your HackSofia invitation was declined',
          text: `${actor} declined the invitation to join the team "${teamName}".`,
        };
  }

  return isAccepted
    ? {
        subject: 'Поканата ти в HackSofia беше приета',
        text: `${actor} прие поканата и се присъедини към отбора „${teamName}“.`,
      }
    : {
        subject: 'Поканата ти в HackSofia беше отказана',
        text: `${actor} отказа поканата да се присъедини към отбора „${teamName}“.`,
      };
}
