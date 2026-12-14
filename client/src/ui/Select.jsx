import { useFieldProps } from './Field.jsx';
import './TextInput.css';
import './Select.css';

// placeholder adds an empty first choice that can't be picked again.
export default function Select({ options, placeholder, className = '', ...props }) {
  const selectProps = useFieldProps(props);
  return (
    <span className={`ui-select ${className}`}>
      <select {...selectProps} className="ui-input ui-select__control">
        {placeholder !== undefined && <option value="" disabled>{placeholder}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </span>
  );
}
