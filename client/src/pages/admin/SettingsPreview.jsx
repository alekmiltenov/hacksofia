import { useTranslation } from 'react-i18next';
import { LANGUAGES } from '../../i18n/i18n.js';
import Section from '../../ui/Section.jsx';
import '../../components/Banner.css'; // the public banner's own look

/** The banner and theme as each language's visitors get them (the fallbacks of toEventSettings in api/adapters.js). */
export default function SettingsPreview({ values }) {
  const { t, i18n } = useTranslation();
  const text = (field, language) => {
    const [own, other] = language === 'bg' ? ['Bg', 'En'] : ['En', 'Bg'];
    return values[field + own].trim() || values[field + other].trim();
  };

  return (
    <Section title={t('admin.settings.preview')}>
      {!values.themeRevealed && <p className="admin__note">{t('admin.settings.previewHidden')}</p>}
      <div className="admin-settings__grid">
        {LANGUAGES.map((language) => {
          const publicText = i18n.getFixedT(language);
          const banner = text('banner', language);
          return (
            <figure key={language} className="admin-settings__preview">
              <figcaption className="admin-settings__caption">{t(`admin.settings.previewLanguage.${language}`)}</figcaption>
              {banner ? (
                <p className="site-banner font-mono" lang={language}>{banner}</p>
              ) : (
                <p className="admin-settings__no-banner">{t('admin.settings.noBanner')}</p>
              )}
              {/* ink-block like the facts band, so the black & white themes colour it the same way */}
              <p className="admin-settings__theme ink-block" lang={language}>
                <span className="admin-settings__theme-label font-mono">{publicText('facts.theme')}</span>
                <strong className="admin-settings__theme-value font-display">
                  {(text('theme', language) || publicText('event.themeUnset')).toUpperCase()}
                </strong>
              </p>
            </figure>
          );
        })}
      </div>
    </Section>
  );
}
