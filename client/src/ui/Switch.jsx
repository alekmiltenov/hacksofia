import { useId } from 'react';
import './Checkbox.css';

// An on/off setting that applies at once ("Looking for a team", "Theme revealed"). A native checkbox with
// role="switch", so it still submits with a form. Every other prop (checked, onChange, name, ref, …) goes to it.
export default function Switch({ label, hint, className = '', ...props }) {
  const hintId = useId();
  return (
    <div className={`ui-check ${className}`}>
      <label className="ui-check__row">
        <input
          type="checkbox"
          role="switch"
          className="ui-check__input ui-check__input--switch"
          aria-describedby={hint ? hintId : undefined}
          {...props}
        />
        <span className="ui-switch" aria-hidden="true" />
        <span className="ui-check__label">{label}</span>
      </label>
      {hint && <p id={hintId} className="ui-check__hint">{hint}</p>}
    </div>
  );
}
