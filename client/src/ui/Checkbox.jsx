import { useId } from 'react';
import { useField } from './Field.jsx';
import { CheckIcon } from './icons.jsx';
import './Checkbox.css';

// One yes/no choice with its label beside it ("I accept the rules"). For an error message, or several
// checkboxes under one question, put it in <Field group>. Every other prop (checked, onChange, name, ref, …)
// goes to the native <input type="checkbox">.
export default function Checkbox({ label, hint, className = '', ...props }) {
  const hintId = useId();
  const field = useField();
  return (
    <div className={`ui-check ${className}`}>
      <label className="ui-check__row">
        <input
          type="checkbox"
          className="ui-check__input"
          aria-describedby={hint ? hintId : undefined}
          aria-invalid={field?.invalid || undefined}
          {...props}
        />
        <span className="ui-check__box" aria-hidden="true"><CheckIcon /></span>
        <span className="ui-check__label">{label}</span>
      </label>
      {hint && <p id={hintId} className="ui-check__hint">{hint}</p>}
    </div>
  );
}
