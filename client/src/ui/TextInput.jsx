import { useFieldProps } from './Field.jsx';
import './TextInput.css';

export default function TextInput({ type = 'text', className = '', ...props }) {
  const inputProps = useFieldProps(props);
  return <input type={type} {...inputProps} className={`ui-input ${className}`} />;
}
