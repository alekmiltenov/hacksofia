import { useFieldProps } from './Field.jsx';
import './TextInput.css';
import './Select.css';

// A native dropdown. options: [{ value, label }]. placeholder adds an empty first choice that can't be picked again.
// Put it in a Field for its label. Every other prop (value, onChange, name, ref, …) goes to the <select>.
export default function Select({ options, placeholder, className = '', ...props }) {
  const fieldProps = useFieldProps();
  return (
    <span className={`ui-select ${className}`}>
      <select className="ui-input ui-select__control" {...fieldProps} {...props}>
        {placeholder !== undefined && <option value="" disabled>{placeholder}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </span>
  );
}
