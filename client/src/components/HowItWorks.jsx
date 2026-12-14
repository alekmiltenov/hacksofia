import { Link } from 'react-router-dom';
import { HOW_IT_WORKS } from '../config.js';
import { useInView } from '../hooks/useInView.js';
import './HowItWorks.css';

// HOW IT WORKS: five steps from sign-up to pitch. Steps marked `now` in config.js are lit up,
// and when the section scrolls in, the line draws itself from step to step.
export default function HowItWorks() {
  const [ref, inView] = useInView({ threshold: 0.25 });
  return (
    <section id="how" className="section how" aria-labelledby="how-title">
      <div className="container">
        <div className="section-head">
          <h2 id="how-title" className="section-title font-display">HOW IT WORKS</h2>
          <Link to="/#register" className="how__cta font-mono">SIGN UP →</Link>
        </div>
        <ol ref={ref} className={`how__steps${inView ? ' how__steps--in' : ''}`}>
          {HOW_IT_WORKS.map((step, i) => {
            const next = HOW_IT_WORKS[i + 1];
            return (
              <li key={step.title} className={`how__step${step.now ? ' how__step--now' : ''}`} style={{ '--i': i }}>
                <div className="how__marker" aria-hidden="true">
                  <span className="how__num font-display">{String(i + 1).padStart(2, '0')}</span>
                  {next && <span className={`how__line${step.now && next.now ? ' how__line--done' : ''}`} />}
                </div>
                <span className="how__when font-mono">{step.when}</span>
                <h3 className="how__title font-display">{step.title}</h3>
                <p className="how__text">{step.text}</p>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
