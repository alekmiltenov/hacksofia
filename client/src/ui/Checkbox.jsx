import { useId } from 'react';
import { joinIds, useField } from './Field.jsx';
import { CheckIcon } from './icons.jsx';
import './Checkbox.css';

// For an error message, or several checkboxes under one question, put it in <Field group>.
export default function Checkbox({ label, hint, className = '', ...props }) {
  const hintId = useId();
  const field = useField();
  return (
    <div className={`ui-check ${className}`}>
      <label className="ui-check__row">
        <input
          type="checkbox"
          aria-invalid={field?.invalid || undefined}
          {...props}
          className="ui-check__input"
          aria-describedby={joinIds(hint && hintId, props['aria-describedby'])}
        />
        <span className="ui-check__box" aria-hidden="true"><CheckIcon /></span>
        <span className="ui-check__label">{label}</span>
      </label>
      {hint && <p id={hintId} className="ui-check__hint">{hint}</p>}
    </div>
  );
}
