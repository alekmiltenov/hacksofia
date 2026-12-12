export function getJoinRequestEmail(
  teamName: string,
  locale: string,
  status: 'pending' | 'accepted' | 'declined',
) {
  const messages =
    locale === 'en'
      ? {
          pending: {
            subject: 'New HackSofia join request',
            text: `Someone requested to join "${teamName}". Review the request on the HackSofia site.`,
          },
          accepted: {
            subject: 'HackSofia join request accepted',
            text: `Your request to join "${teamName}" was accepted.`,
          },
          declined: {
            subject: 'HackSofia join request declined',
            text: `Your request to join "${teamName}" was declined.`,
          },
        }
      : {
          pending: {
            subject: 'Нова заявка за присъединяване в HackSofia',
            text: `Има нова заявка за присъединяване към „${teamName}“. Виж заявката на сайта на HackSofia.`,
          },
          accepted: {
            subject: 'Заявката ти за присъединяване в HackSofia е приета',
            text: `Заявката ти за присъединяване към „${teamName}“ е приета.`,
          },
          declined: {
            subject: 'Заявката ти за присъединяване в HackSofia е отказана',
            text: `Заявката ти за присъединяване към „${teamName}“ е отказана.`,
          },
        };
  return messages[status];
}
