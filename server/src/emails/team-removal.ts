export function getTeamRemovalEmail(teamName: string, locale: string) {
  if (locale === 'en') {
    return {
      subject: 'Your HackSofia team membership changed',
      text: `You were removed from the team "${teamName}". You can create or join another team on the HackSofia site.`,
    };
  }

  return {
    subject: 'Промяна в отбора ти в HackSofia',
    text: `Вече не си част от отбора „${teamName}“. Можеш да създадеш отбор или да се присъединиш към друг на сайта на HackSofia.`,
  };
}
