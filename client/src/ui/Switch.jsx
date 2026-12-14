import { useId } from 'react';
import { joinIds } from './Field.jsx';
import './Checkbox.css';

// A native checkbox with role="switch", so it still submits with a form.
export default function Switch({ label, hint, className = '', ...props }) {
  const hintId = useId();
  return (
    <div className={`ui-check ${className}`}>
      <label className="ui-check__row">
        <input
          type="checkbox"
          role="switch"
          {...props}
          className="ui-check__input ui-check__input--switch"
          aria-describedby={joinIds(hint && hintId, props['aria-describedby'])}
        />
        <span className="ui-switch" aria-hidden="true" />
        <span className="ui-check__label">{label}</span>
      </label>
      {hint && <p id={hintId} className="ui-check__hint">{hint}</p>}
    </div>
  );
}
