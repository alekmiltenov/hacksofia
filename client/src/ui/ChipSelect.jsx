import { useField } from './Field.jsx';
import './ChipSelect.css';

// Each chip is a native checkbox, so a form submits every chosen value under `name`.
export default function ChipSelect({
  name,
  options,
  value,
  onChange,
  disabled = false,
  className = '',
  ...props
}) {
  const field = useField();

  function toggle(optionValue) {
    const isChosen = value.includes(optionValue);
    onChange(isChosen ? value.filter((v) => v !== optionValue) : [...value, optionValue]);
  }

  return (
    <div {...props} className={`ui-chips ${className}`}>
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
