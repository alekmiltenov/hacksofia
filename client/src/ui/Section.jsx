import { useId } from 'react';
import './Section.css';

export default function Section({ title, eyebrow, actions, className = '', children, ...props }) {
  const titleId = useId();
  return (
    <section {...props} className={`ui-section ${className}`} aria-labelledby={titleId}>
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
