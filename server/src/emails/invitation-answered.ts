export function getInvitationAnsweredEmail(
  name: string,
  teamName: string,
  isAccepted: boolean,
  locale: string,
) {
  if (locale === 'en') {
    return isAccepted
      ? {
          subject: 'Your HackSofia invitation was accepted',
          text: `${name} accepted the invitation and joined the team "${teamName}".`,
        }
      : {
          subject: 'Your HackSofia invitation was declined',
          text: `${name} declined the invitation to join the team "${teamName}".`,
        };
  }

  return isAccepted
    ? {
        subject: 'Поканата ти в HackSofia беше приета',
        text: `${name} прие поканата и се присъедини към отбора „${teamName}“.`,
      }
    : {
        subject: 'Поканата ти в HackSofia беше отказана',
        text: `${name} отказа поканата да се присъедини към отбора „${teamName}“.`,
      };
}
