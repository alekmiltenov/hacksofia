export function getInvitationReceivedEmail(teamName: string, locale: string) {
  if (locale === 'en') {
    return {
      subject: 'You were invited to a HackSofia team',
      text: `The team "${teamName}" invited you to join. Open the HackSofia site to accept or decline the invitation.`,
    };
  }

  return {
    subject: 'Покана за отбор в HackSofia',
    text: `Отборът „${teamName}“ те кани да се присъединиш. Отвори сайта на HackSofia, за да приемеш или откажеш поканата.`,
  };
}
