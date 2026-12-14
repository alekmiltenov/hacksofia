import { useTranslation } from 'react-i18next';
import { LANGUAGES, setLanguage } from '../i18n/i18n.js';
import './LanguageSwitch.css';

// Each language is named in itself, so these are not translated.
const NAMES = { bg: 'Български', en: 'English' };

export default function LanguageSwitch() {
  const { t, i18n } = useTranslation();
  return (
    <div className="language-switch font-mono" role="group" aria-label={t('language.label')}>
      {LANGUAGES.map((code) => (
        <button
          key={code}
          type="button"
          lang={code}
          title={NAMES[code]}
          aria-pressed={i18n.language === code}
          onClick={() => setLanguage(code)}
        >
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
