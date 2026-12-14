import { useFieldProps } from './Field.jsx';
import './TextInput.css';

// One line of text (type text, email, tel, url, search, …). Put it in a Field for its label.
// Every other prop goes to the <input>; pass value + onChange to control it, and ref to reach the <input>.
export default function TextInput({ type = 'text', className = '', ...props }) {
  const fieldProps = useFieldProps();
  return <input type={type} className={`ui-input ${className}`} {...fieldProps} {...props} />;
}
