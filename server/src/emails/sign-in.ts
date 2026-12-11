export function getSignInEmail(link: string, locale?: string) {
  if (locale === 'en') {
    return {
      subject: 'Sign in to HackSofia',
      text: `Use this link to sign in to HackSofia:\n\n${link}\n\nThis one-time link expires in 15 minutes. If you did not request it, you can ignore this email.`,
    };
  }

  return {
    subject: 'Вход в HackSofia',
    text: `Използвай този линк, за да влезеш в HackSofia:\n\n${link}\n\nЛинкът е за еднократна употреба и е валиден 15 минути. Ако не си поискал линка, можеш да пренебрегнеш този имейл.`,
  };
}
