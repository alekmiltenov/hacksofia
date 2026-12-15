import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EVENT } from '../config.js';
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
  const { headlineSponsor, sponsors, partners } = useEventContent();
  const showSponsorsStrip = sponsors.length > 0;
  const showPartnersStrip = partners.length > 0;
  if (!headlineSponsor && !showSponsorsStrip && !showPartnersStrip) return null;

  return (
    <section className="section sponsors" aria-label={t('sponsors.title')}>
      <div className="container">
        <PageHeader
          titleAs="h2"
          title={t('sponsors.title')}
          actions={<Button variant="ghost" size="s" href={`mailto:${EVENT.contactEmail}`}>{t('sponsors.become')}</Button>}
        />
        {headlineSponsor && <HeadlineSponsor sponsor={headlineSponsor} />}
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
                  <small className={`font-mono sponsors__tier${['GOLD', 'ALPHA'].includes(sponsor.tier) ? ' sponsors__tier--gold' : ''}`}>{t(`sponsors.tiers.${sponsor.tier.toLowerCase()}`)}</small>
                </SponsorLink>
              ))}
            </Marquee>
          )}
          {showPartnersStrip && (
            <Marquee seconds={44} reverse>
              {partners.map((partner, i) => (
                <SponsorLink key={i} sponsor={partner} className="sponsors__partner font-mono">
                  <SponsorLogo sponsor={partner} className="sponsors__partner-logo">[{partner.name}]</SponsorLogo> <i>✳</i>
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

function HeadlineSponsor({ sponsor }) {
  const { t } = useTranslation();
  const [logoFailed, setLogoFailed] = useState(false);
  const showLogo = sponsor.logo && !logoFailed;
  const cardRef = useRef(null);
  const stageRef = useTiltEffect({ track: cardRef });
  const hasUrl = Boolean(sponsor.url && sponsor.url !== '#');
  const plateClass = `headline-sponsor__plate${showLogo && sponsor.logoFills ? ' headline-sponsor__plate--filled' : ''}`;
  const content = showLogo
    ? <img src={sponsor.logo} alt={t('sponsors.logoAlt', { name: sponsor.name })} onError={() => setLogoFailed(true)} />
    : <span className="font-mono">{t('sponsors.logo')}</span>;

  return (
    <Card as="article" shadow ref={cardRef} className="headline-sponsor">
      <div className="headline-sponsor__text">
        <Badge stamp className="headline-sponsor__badge">{t('sponsors.headline')}</Badge>
        <div>
          <span className="headline-sponsor__name font-display">{sponsor.name.toUpperCase()}</span>
          {sponsor.blurb && <p>{sponsor.blurb}</p>}
        </div>
      </div>
      <div ref={stageRef} className="headline-sponsor__stage">
        <span className="headline-sponsor__shadow" aria-hidden="true" />
        {hasUrl ? (
          <a className={plateClass} href={sponsor.url} target="_blank" rel="noreferrer" aria-label={t('sponsors.website', { name: sponsor.name })}>{content}</a>
        ) : (
          <div className={plateClass}>{content}</div>
        )}
      </div>
    </Card>
  );
}

// A strip sponsor's logo, or `children` (its name) when it has no logo or the logo doesn't load.
function SponsorLogo({ sponsor, className, children }) {
  const { t } = useTranslation();
  const [logoFailed, setLogoFailed] = useState(false);
  if (!sponsor.logo || logoFailed) return children;
  return <img src={sponsor.logo} alt={t('sponsors.logoAlt', { name: sponsor.name })} className={className} onError={() => setLogoFailed(true)} />;
}

// A link to the sponsor's website when it has one.
function SponsorLink({ sponsor, className, children }) {
  const { t } = useTranslation();
  if (!sponsor.url) return <div className={className}>{children}</div>;
  return (
    <a className={className} href={sponsor.url} target="_blank" rel="noreferrer" aria-label={t('sponsors.website', { name: sponsor.name })}>{children}</a>
  );
}
