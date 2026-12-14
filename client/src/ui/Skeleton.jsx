import './Skeleton.css';

// Screen readers skip it, so say "loading" somewhere else (a Spinner, or the Table's loading prop).
export default function Skeleton({ width = '100%', height = '1em', className = '', ...props }) {
  return <span {...props} className={`ui-skeleton ${className}`} style={{ width, height }} aria-hidden="true" />;
}
