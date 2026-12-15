import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { getFacts } from '../config.js';
import { useEventContent } from '../hooks/useEventContent.jsx';
import { useInView } from '../hooks/useInView.js';
import WhenCalendar from './EventInfo/WhenCalendar.jsx';
import ScrambleText from './ScrambleText.jsx';
import './FactsBand.css';

// The map and its data (~100 KB) load on their own, after the page is up. If they can't, the page does without them.
const WhereMap = lazy(() => import('./EventInfo/WhereMap.jsx').catch(() => ({ default: EmptyMap })));

// Accent-coloured band: the WHEN calendar and WHERE map on top, the short facts in a row underneath.
// Everything starts when scrolled into view.
export default function FactsBand() {
  const { t } = useTranslation();
  const [ref, inView] = useInView({ threshold: 0.3 });
  const [factsRef, factsInView] = useInView({ threshold: 0.3 });
  const facts = getFacts(useEventContent(), t);

  return (
    <section className="facts ink-block" aria-label={t('facts.label')}>
      <div className="container">
        <div ref={ref} className={`facts__hero${inView ? ' facts__hero--visible' : ''}`}>
          <WhenCalendar play={inView} />
          <Suspense fallback={<EmptyMap />}>
            <WhereMap play={inView} />
          </Suspense>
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

function EmptyMap() {
  const { t } = useTranslation();
  return (
    <div className="where">
      <span className="facts__label font-mono">{t('where.label')}</span>
      <div className="where__map" />
    </div>
  );
}
