import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import bg from './bg.json';
import en from './en.json';

// Site language: the visitor's saved choice, otherwise Bulgarian. The browser's language is deliberately ignored.

const STORAGE_KEY = 'hacksofia-language';
export const LANGUAGES = ['bg', 'en'];

i18n.on('languageChanged', (language) => {
  document.documentElement.lang = language;
  document.title = i18n.t('meta.title');
  document.querySelector('meta[name="description"]')?.setAttribute('content', i18n.t('meta.description'));
});

i18n.use(initReactI18next).init({
  resources: { bg: { translation: bg }, en: { translation: en } },
  lng: readStored() ?? 'bg',
  fallbackLng: 'bg',
  interpolation: { escapeValue: false }, // React already escapes
});

export default i18n;

export function setLanguage(language) {
  i18n.changeLanguage(language);
  try {
    localStorage.setItem(STORAGE_KEY, language);
  } catch {
    /* storage blocked: fine, the choice just won't be remembered */
  }
}

function readStored() {
  try {
    const language = localStorage.getItem(STORAGE_KEY);
    return LANGUAGES.includes(language) ? language : null;
  } catch {
    return null;
  }
}
