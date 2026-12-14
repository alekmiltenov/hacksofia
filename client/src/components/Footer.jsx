import { useTranslation } from 'react-i18next';
import { EVENT } from '../config.js';
import { localized } from '../i18n/format.js';
import Faq from './Faq.jsx';
import Logo from './Logo/Logo.jsx';
import './Footer.css';

export default function Footer() {
  const { t } = useTranslation();
  const { venue } = EVENT;
  return (
    <footer className="footer">
      <div className="footer__inner container">
        <Faq />
        <Logo variant="line" className="footer__logo" />
        <div className="footer__meta font-mono">
          <span>{EVENT.contactEmail || t('footer.contactUnset')} · {venue.name}, {localized(venue, 'address')}, {localized(venue, 'city')}</span>
          <span>{t('footer.photoCredit')}</span>
          <span>{t('footer.mapCredit')}</span>
        </div>
      </div>
    </footer>
  );
}
