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

// Without a locale there is no account yet, so we don't know the language: send both.
export function getSignInEmail(link: string, locale?: string) {
  if (!locale) {
    return {
      subject: `${texts.en.subject} / ${texts.bg.subject}`,
      text: `${texts.en.getText(link)}\n\n---\n\n${texts.bg.getText(link)}`,
    };
  }
  const { subject, getText } = locale === 'en' ? texts.en : texts.bg;
  return { subject, text: getText(link) };
}
