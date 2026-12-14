import { useRef, useState } from 'react';
import { EVENT, HEADLINE_SPONSOR, PARTNERS, SHOW_SPONSOR_STRIPS, SPONSORS } from '../config.js';
import { useTiltEffect } from '../hooks/useTiltEffect.js';
import Marquee from './Marquee.jsx';
import './Sponsors.css';

export default function Sponsors() {
  const showSponsorsStrip = SHOW_SPONSOR_STRIPS && SPONSORS.length > 0;
  const showPartnersStrip = SHOW_SPONSOR_STRIPS && PARTNERS.length > 0;
  if (!HEADLINE_SPONSOR && !showSponsorsStrip && !showPartnersStrip) return null;

  return (
    <section className="section sponsors" aria-label="Sponsors">
      <div className="container">
        <div className="section-head">
          <h2 className="section-title font-display">SPONSORS</h2>
          <a className="sponsors__cta font-mono" href={`mailto:${EVENT.contactEmail}`}>BECOME A SPONSOR →</a>
        </div>
        {HEADLINE_SPONSOR && <HeadlineSponsor sponsor={HEADLINE_SPONSOR} />}
      </div>

      {(showSponsorsStrip || showPartnersStrip) && (
        <div className="sponsors__strips">
          {showSponsorsStrip && (
            <Marquee seconds={36}>
              {SPONSORS.map((sponsor, i) => (
                <div key={i} className="sponsors__tile">
                  {sponsor.logo
                    ? <img src={sponsor.logo} alt={sponsor.name} className="sponsors__tile-logo" />
                    : <b className="sponsors__tile-name font-display">{sponsor.name}</b>}
                  <small className={`font-mono sponsors__tier${sponsor.tier === 'GOLD' ? ' sponsors__tier--gold' : ''}`}>{sponsor.tier}</small>
                </div>
              ))}
            </Marquee>
          )}
          {showPartnersStrip && (
            <Marquee seconds={44} reverse>
              {PARTNERS.map((name, i) => (
                <span key={i} className="sponsors__partner font-mono">[{name}] <i>✳</i></span>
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
  const [logoFailed, setLogoFailed] = useState(false);
  const showLogo = sponsor.logo && !logoFailed;
  const cardRef = useRef(null);
  const stageRef = useTiltEffect({ track: cardRef });
  const hasUrl = Boolean(sponsor.url && sponsor.url !== '#');
  const plateClass = `headline-sponsor__plate${showLogo && sponsor.logoFills ? ' headline-sponsor__plate--filled' : ''}`;
  const content = showLogo
    ? <img src={sponsor.logo} alt={`${sponsor.name} logo`} onError={() => setLogoFailed(true)} />
    : <span className="font-mono">SPONSOR LOGO</span>;

  return (
    <article ref={cardRef} className="headline-sponsor">
      <div className="headline-sponsor__text">
        <span className="headline-sponsor__badge font-mono">HEADLINE SPONSOR</span>
        <div>
          <span className="headline-sponsor__name font-display">{sponsor.name.toUpperCase()}</span>
          <p>{sponsor.blurb}</p>
        </div>
      </div>
      <div ref={stageRef} className="headline-sponsor__stage">
        <span className="headline-sponsor__shadow" aria-hidden="true" />
        {hasUrl ? (
          <a className={plateClass} href={sponsor.url} aria-label={`${sponsor.name} website`}>{content}</a>
        ) : (
          <div className={plateClass}>{content}</div>
        )}
      </div>
    </article>
  );
}
