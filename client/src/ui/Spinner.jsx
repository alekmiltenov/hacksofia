import './Spinner.css';

// label={null} makes it decoration only (Button uses that, because it already says it's busy).
export default function Spinner({ label = 'Loading', size = 'm', className = '', ...props }) {
  return (
    <span {...props} className={`ui-spinner ui-spinner--${size} ${className}`} role={label ? 'status' : undefined}>
      <i />
      <i />
      <i />
      {label && <span className="visually-hidden">{label}</span>}
    </span>
  );
}
