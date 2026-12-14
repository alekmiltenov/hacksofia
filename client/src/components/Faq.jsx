import { useId, useState } from 'react';
import { EVENT, FAQ } from '../config.js';
import './Faq.css';

// FAQ: questions from config.js, two columns on desktop. The first one starts open.
export default function Faq() {
  const [open, setOpen] = useState(0);
  const baseId = useId();
  if (!FAQ.length) return null;
  return (
    <section id="faq" className="section faq" aria-labelledby="faq-title">
      <div className="container">
        <div className="section-head">
          <h2 id="faq-title" className="section-title font-display">FAQ</h2>
          <a className="faq__cta font-mono" href={`mailto:${EVENT.contactEmail}`}>STILL STUCK? EMAIL US →</a>
        </div>
        {/* first half in the left column, second half in the right: on phones they stack in order */}
        <div className="faq__list">
          {[FAQ.slice(0, Math.ceil(FAQ.length / 2)), FAQ.slice(Math.ceil(FAQ.length / 2))].map((column, c) => (
            <div key={c} className="faq__column">
              {column.map((item, k) => {
                const i = c ? Math.ceil(FAQ.length / 2) + k : k;
                const isOpen = open === i;
                const id = `${baseId}-${i}`;
                return (
                  <div key={item.q} className={`faq__item${isOpen ? ' faq__item--open' : ''}`}>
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
      </div>
    </section>
  );
}
