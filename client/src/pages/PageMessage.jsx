import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

// Simple centred message for loading / not found states.
export default function PageMessage({ title, children }) {
  const { t } = useTranslation();
  return (
    <section className="container section" style={{ minHeight: '50vh' }}>
      {title && <h1 className="section-title font-display">{title}</h1>}
      <p className="font-mono" style={{ color: 'var(--grey-text)' }}>{children}</p>
      {title && <Link to="/" className="button button--accent" style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>{t('common.backHome')}</Link>}
    </section>
  );
}
