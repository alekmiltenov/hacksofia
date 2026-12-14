import { useField } from './Field.jsx';
import './ChipSelect.css';

// Several choices from a fixed list, shown as chips (skills). Each chip is a native checkbox, so a form submits
// every chosen value under `name`. Put it in <Field group> for the question, hint and error.
// options: [{ value, label }]. value: array of chosen values. onChange(nextArray).
export default function ChipSelect({ name, options, value, onChange, disabled = false, ref }) {
  const field = useField();

  function toggle(optionValue) {
    const isChosen = value.includes(optionValue);
    onChange(isChosen ? value.filter((v) => v !== optionValue) : [...value, optionValue]);
  }

  return (
    <div ref={ref} className="ui-chips">
      {options.map((option) => (
        <label key={option.value} className="ui-chip">
          <input
            type="checkbox"
            className="ui-chip__input"
            name={name}
            value={option.value}
            checked={value.includes(option.value)}
            onChange={() => toggle(option.value)}
            disabled={disabled}
            aria-invalid={field?.invalid || undefined}
          />
          <span className="ui-chip__mark" aria-hidden="true" />
          {option.label}
        </label>
      ))}
    </div>
  );
}
