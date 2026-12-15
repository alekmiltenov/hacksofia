import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

// Puts a title in front of the site's name in the tab while the calling page is shown. No title: the site's own stays.
export function usePageTitle(title) {
  const { i18n } = useTranslation();
  const { language } = i18n;
  useEffect(() => {
    if (!title) return undefined;
    document.title = `${title} · HackSofia`;
    return () => {
      document.title = i18n.t('meta.title');
    };
  }, [title, language, i18n]); // `language`: i18n.js writes the site's own title on every language change
}
