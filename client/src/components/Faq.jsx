import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EVENT, getFaq } from '../config.js';
import { useEventContent } from '../hooks/useEventContent.jsx';
import './Faq.css';

// FAQ in the footer: questions from config.js, two columns on desktop. The first one starts open.
export default function Faq() {
  const [open, setOpen] = useState(0);
  const baseId = useId();
  const { t } = useTranslation();
  const { venue, datesText } = useEventContent();
  const faq = getFaq({ venue: `${venue.name}, ${venue.address}`, datesText }, t);
  if (!faq.length) return null;
  const half = Math.ceil(faq.length / 2);
  return (
    <section id="faq" aria-labelledby="faq-title">
      <div className="faq__head">
        <h2 id="faq-title" className="faq__title font-display">{t('faq.title')}</h2>
        <a className="faq__cta font-mono" href={`mailto:${EVENT.contactEmail}`}>{t('faq.email')}</a>
      </div>
      {/* first half in the left column, second half in the right: on phones they stack in order */}
      <div className="faq__list">
        {[faq.slice(0, half), faq.slice(half)].map((column, c) => (
          <div key={c} className="faq__column">
            {column.map((item, k) => {
              const i = c ? half + k : k;
              const isOpen = open === i;
              const id = `${baseId}-${i}`;
              return (
                <div key={i} className={`faq__item${isOpen ? ' faq__item--open' : ''}`}>
                  <h3 className="faq__q">
                    <button
                      type="button"
                      className="faq__button font-display"
                      aria-expanded={isOpen}
                      aria-controls={id}
                      onClick={() => setOpen(isOpen ? -1 : i)}
                    >
                      <span>{item.q.toUpperCase()}</span>
                      <span className="faq__sign" aria-hidden="true" />
                    </button>
                  </h3>
                  <div id={id} className="faq__a" aria-hidden={!isOpen}>
                    <div className="faq__a-inner"><p>{item.a}</p></div>
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}
