import { useFieldProps } from './Field.jsx';
import './TextInput.css';

export default function TextArea({ className = '', ...props }) {
  const textAreaProps = useFieldProps(props);
  return <textarea {...textAreaProps} className={`ui-input ui-input--area ${className}`} />;
}
