import { useEffect, useRef } from 'react';
import { useField } from './Field.jsx';
import './ChipSelect.css';

// Each chip is a native checkbox, so a form submits every chosen value under `name`.
// In a required <Field group>, the form's native validation fails until at least one chip is chosen
// (requiredMessage is what the browser shows) and its legend says "(required)" to screen readers.
// Forms with noValidate check value.length themselves.
export default function ChipSelect({
  name,
  options,
  value,
  onChange,
  disabled = false,
  requiredMessage = 'Pick at least one',
  className = '',
  ...props
}) {
  const field = useField();
  const firstRef = useRef(null);
  const isMissing = Boolean(field?.required) && value.length === 0;
  const setNeedsRequiredText = field?.setNeedsRequiredText;

  useEffect(() => {
    if (!setNeedsRequiredText) return undefined;
    setNeedsRequiredText(true);
    return () => setNeedsRequiredText(false);
  }, [setNeedsRequiredText]);

  useEffect(() => {
    firstRef.current?.setCustomValidity(isMissing ? requiredMessage : '');
  }, [isMissing, requiredMessage]);

  function toggle(optionValue) {
    const isChosen = value.includes(optionValue);
    onChange(isChosen ? value.filter((v) => v !== optionValue) : [...value, optionValue]);
  }

  return (
    <div {...props} className={`ui-chips ${className}`}>
      {options.map((option, index) => (
        <label key={option.value} className="ui-chip">
          <input
            ref={index === 0 ? firstRef : undefined}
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
