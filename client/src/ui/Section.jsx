import { useId } from 'react';
import './Section.css';

// A titled part of a page (an <h2> under the PageHeader): "Members", "Join requests", "Danger zone".
// eyebrow: small mono line above the title. actions: buttons on the right of the title.
export default function Section({ title, eyebrow, actions, className = '', children }) {
  const titleId = useId();
  return (
    <section className={`ui-section ${className}`} aria-labelledby={titleId}>
      <div className="ui-section__head">
        <div>
          {eyebrow && <p className="ui-section__eyebrow">{eyebrow}</p>}
          <h2 id={titleId} className="ui-section__title">{title}</h2>
        </div>
        {actions && <div className="ui-section__actions">{actions}</div>}
      </div>
      {children}
    </section>
  );
}
