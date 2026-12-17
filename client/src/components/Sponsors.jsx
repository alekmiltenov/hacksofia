import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EVENT, HEADLINE_SPONSOR } from '../config.js';
import { useEventContent } from '../hooks/useEventContent.jsx';
import { useTiltEffect } from '../hooks/useTiltEffect.js';
import Badge from '../ui/Badge.jsx';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import PageHeader from '../ui/PageHeader.jsx';
import Marquee from './Marquee.jsx';
import './Sponsors.css';

export default function Sponsors() {
  const { t } = useTranslation();
  const { sponsors, partners } = useEventContent();
  const showSponsorsStrip = sponsors.length > 0;
  const showPartnersStrip = partners.length > 0;

  return (
    <section data-section="sponsors" className="section sponsors" aria-label={t('sponsors.title')}>
      <div className="container">
        <PageHeader
          titleAs="h2"
          title={t('sponsors.title')}
          actions={<Button variant="ghost" size="s" href={`mailto:${EVENT.contactEmail}`}>{t('sponsors.become')}</Button>}
        />
        <HeadlineSponsor />
      </div>

      {(showSponsorsStrip || showPartnersStrip) && (
        <div className="sponsors__strips">
          {showSponsorsStrip && (
            <Marquee seconds={36}>
              {sponsors.map((sponsor, i) => (
                <SponsorLink key={i} sponsor={sponsor} className="sponsors__tile">
                  <SponsorLogo sponsor={sponsor} className="sponsors__tile-logo">
                    <b className="sponsors__tile-name font-display">{sponsor.name}</b>
                  </SponsorLogo>
                  <small className={`font-mono sponsors__tier${sponsor.tier === 'ALPHA' ? ' sponsors__tier--gold' : ''}`}>{t(`sponsors.tiers.${sponsor.tier.toLowerCase()}`)}</small>
                </SponsorLink>
              ))}
            </Marquee>
          )}
          {showPartnersStrip && (
            <Marquee seconds={44} reverse>
              {partners.map((partner, i) => (
                <SponsorLink key={i} sponsor={partner} className="sponsors__partner font-mono">
                  <SponsorLogo sponsor={partner} className="sponsors__partner-logo">[{partner.name}]</SponsorLogo> <i>{'✳\uFE0E'}</i>
                </SponsorLink>
              ))}
            </Marquee>
          )}
        </div>
      )}
    </section>
  );
}

// The logo plate tilts toward the mouse anywhere over the card (or with phone tilt).
// Light tricks are pure CSS driven by the hook's --lean-x/--lean-y: tilted glossy band, parallax, moving shadow.

function HeadlineSponsor() {
  const { t } = useTranslation();
  const cardRef = useRef(null);
  const stageRef = useTiltEffect({ track: cardRef });

  return (
    <Card as="article" shadow ref={cardRef} className="headline-sponsor">
      <div className="headline-sponsor__text">
        <Badge stamp className="headline-sponsor__badge">{t('sponsors.headline')}</Badge>
        <div>
          <span className="headline-sponsor__name font-display">{HEADLINE_SPONSOR.name.toUpperCase()}</span>
        </div>
      </div>
      <div ref={stageRef} className="headline-sponsor__stage">
        <span className="headline-sponsor__shadow" aria-hidden="true" />
        <div className="headline-sponsor__plate">
          <img src={HEADLINE_SPONSOR.logo} alt={t('sponsors.logoAlt', HEADLINE_SPONSOR)} loading="lazy" decoding="async" />
        </div>
      </div>
    </Card>
  );
}

// The sponsor's logo, or `children` when it has none or it doesn't load.
function SponsorLogo({ sponsor, className, children }) {
  const { t } = useTranslation();
  const [logoFailed, setLogoFailed] = useState(false);
  if (!sponsor.logo || logoFailed) return children;
  return <img src={sponsor.logo} alt={t('sponsors.logoAlt', { name: sponsor.name })} className={className} loading="lazy" decoding="async" onError={() => setLogoFailed(true)} />;
}

// A link to the sponsor's website when it has one.
function SponsorLink({ sponsor, className, children }) {
  const { t } = useTranslation();
  if (!sponsor.url) return <div className={className}>{children}</div>;
  return (
    <a className={className} href={sponsor.url} target="_blank" rel="noreferrer" aria-label={t('sponsors.website', { name: sponsor.name })}>{children}</a>
  );
}
