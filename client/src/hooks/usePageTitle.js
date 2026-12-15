import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

// Sets the tab title to "<title> · HackSofia" while the calling page is shown; a page without a title (still loading, not found, failed) gets the site's own.
export function usePageTitle(title) {
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  useEffect(() => {
    // The language change handler in i18n.js resets the title first; running again on `language` writes this one over it.
    if (title) document.title = `${title} · HackSofia`;
    return () => {
      document.title = t('meta.title');
    };
  }, [title, language, t]);
}
