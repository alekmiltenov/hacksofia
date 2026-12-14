import { useField } from './Field.jsx';
import './RadioGroup.css';

// Native radios, so arrow keys and form submit work as usual. Put it in <Field group> for the question and error.
export default function RadioGroup({ name, options, value, onChange, disabled = false, className = '', ...props }) {
  const field = useField();
  return (
    <div {...props} className={`ui-radios ${className}`}>
      {options.map((option) => (
        <label key={option.value} className="ui-radio">
          <input
            type="radio"
            className="ui-radio__input"
            name={name}
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
            disabled={disabled}
            required={field?.required || undefined}
            aria-invalid={field?.invalid || undefined}
          />
          <span className="ui-radio__dot" aria-hidden="true" />
          {option.label}
        </label>
      ))}
    </div>
  );
}
