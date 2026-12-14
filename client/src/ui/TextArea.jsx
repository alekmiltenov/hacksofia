import { useFieldProps } from './Field.jsx';
import './TextInput.css';

// Several lines of plain text (bio, project description). Put it in a Field for its label.
// Every other prop goes to the <textarea>, including value, onChange, maxLength, rows and ref.
export default function TextArea({ className = '', ...props }) {
  const fieldProps = useFieldProps();
  return <textarea className={`ui-input ui-input--area ${className}`} {...fieldProps} {...props} />;
}
