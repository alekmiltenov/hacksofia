import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { getFacts } from '../config.js';
import { useEventContent } from '../hooks/useEventContent.jsx';
import { useInView } from '../hooks/useInView.js';
import WhenCalendar from './EventInfo/WhenCalendar.jsx';
import './EventInfo/WhereMap.css';
import ScrambleText from './ScrambleText.jsx';
import './FactsBand.css';

// The map's code (~90 KB) is downloaded only when the section scrolls into view, so it doesn't compete with the fonts and
// the script. Its place, label and text are on the page from the start, so nothing moves when the map arrives. If it can't
// load, the page does without it.
const WhereMap = lazy(() => import('./EventInfo/WhereMap.jsx').catch(() => ({ default: () => null })));

// Accent-coloured band: the WHEN calendar and WHERE map on top, the short facts in a row underneath.
// Everything starts when scrolled into view.
export default function FactsBand() {
  const { t } = useTranslation();
  const [ref, inView] = useInView({ threshold: 0.3 });
  const [factsRef, factsInView] = useInView({ threshold: 0.3 });
  const event = useEventContent();
  const facts = getFacts(event, t);
  const { venue } = event;
  const emptyMap = <div className="where__map" />;

  return (
    <section className="facts ink-block" aria-label={t('facts.label')}>
      <div className="container">
        <div ref={ref} className={`facts__hero${inView ? ' facts__hero--visible' : ''}`}>
          <WhenCalendar play={inView} />
          <figure className="where">
            <span className="facts__label font-mono">{t('where.label')}</span>
            {inView ? <Suspense fallback={emptyMap}><WhereMap play /></Suspense> : emptyMap}
            <figcaption className="where__text">
              <strong className="font-display">{(venue.name ?? t('event.venueTba')).toUpperCase()}</strong>
              <span className="font-mono">{[venue.address, venue.coordinates].filter(Boolean).join(' · ')}</span>
            </figcaption>
          </figure>
        </div>
        <div ref={factsRef} className={`facts__grid${factsInView ? ' facts__grid--visible' : ''}`}>
          {facts.map((fact, i) => (
            <div key={fact.id} className="facts__item" style={{ transitionDelay: `${i * 110}ms` }}>
              <span className="facts__label font-mono">{fact.label}</span>
              <ScrambleText
                as="strong"
                className="facts__value font-display"
                style={{ '--letters': Math.max(...fact.value.split(/[ -]/).map((word) => word.length)) }}
                text={fact.value}
                play={factsInView}
                delayMs={200 + i * 110}
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
