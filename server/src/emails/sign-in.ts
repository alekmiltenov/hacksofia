const texts = {
  en: {
    subject: 'Sign in to HackSofia',
    getText: (link: string) =>
      `Use this link to sign in to HackSofia:\n\n${link}\n\nThis one-time link expires in 15 minutes. If you did not request it, you can ignore this email.`,
  },
  bg: {
    subject: 'Вход в HackSofia',
    getText: (link: string) =>
      `Използвай този линк, за да влезеш в HackSofia:\n\n${link}\n\nЛинкът е за еднократна употреба и е валиден 15 минути. Ако не си поискал линка, можеш да пренебрегнеш този имейл.`,
  },
};

export function getSignInEmail(link: string, locale: string) {
  const { subject, getText } = locale === 'en' ? texts.en : texts.bg;
  return { subject, text: getText(link) };
}
