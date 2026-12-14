import { useField } from './Field.jsx';
import './RadioGroup.css';

// One choice out of a few (T-shirt size, grade). Native radios, so arrow keys and form submit work as usual.
// Put it in <Field group>, which gives the question (legend), hint and error.
// options: [{ value, label }]. value: the chosen value. onChange(value).
export default function RadioGroup({ name, options, value, onChange, disabled = false, ref }) {
  const field = useField();
  return (
    <div ref={ref} className="ui-radios">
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
