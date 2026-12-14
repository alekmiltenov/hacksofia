import { EVENT, MAP_CREDIT, PHOTO_CREDIT } from '../config.js';
import { useEventContent } from '../hooks/useEventContent.jsx';
import Faq from './Faq.jsx';
import Logo from './Logo/Logo.jsx';
import './Footer.css';

export default function Footer() {
  const { venue } = useEventContent();
  return (
    <footer className="footer">
      <div className="footer__inner container">
        <Faq />
        <Logo variant="line" className="footer__logo" />
        <div className="footer__meta font-mono">
          <span>{EVENT.contactEmail} · {venue.full}</span>
          <span>{PHOTO_CREDIT}</span>
          <span>{MAP_CREDIT}</span>
        </div>
      </div>
    </footer>
  );
}
