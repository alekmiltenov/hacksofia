import './Spinner.css';

// Three blinking squares, like a terminal that's busy. Screen readers hear `label`; with label={null} it's
// decoration only (Button uses that, because it already says it's busy).
export default function Spinner({ label = 'Loading', size = 'm' }) {
  return (
    <span className={`ui-spinner ui-spinner--${size}`} role={label ? 'status' : undefined}>
      <i />
      <i />
      <i />
      {label && <span className="visually-hidden">{label}</span>}
    </span>
  );
}
