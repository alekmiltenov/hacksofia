import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { EVENT } from '../config.js';
import { useEventContent } from '../hooks/useEventContent.jsx';
import Faq from './Faq.jsx';
import Logo from './Logo/Logo.jsx';
import './Footer.css';

export default function Footer() {
  const { t } = useTranslation();
  const { venue } = useEventContent();
  return (
    <footer className="footer">
      <div className="footer__inner container">
        <Faq />
        <Logo variant="line" className="footer__logo" />
        <div className="footer__meta font-mono">
          <span>{EVENT.contactEmail} · {venue.full}</span>
          <span>
            <Link to="/privacy">{t('legal.privacyTitle')}</Link> · <Link to="/rules">{t('legal.rulesTitle')}</Link>
          </span>
          <span>{t('footer.photoCredit')}</span>
          <span>{t('footer.mapCredit')}</span>
        </div>
      </div>
    </footer>
  );
}
