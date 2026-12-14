import './Skeleton.css';

// A dotted placeholder in the shape of content that is still loading. Screen readers skip it,
// so say "loading" somewhere else (a Spinner, or the Table's loading prop).
export default function Skeleton({ width = '100%', height = '1em', className = '' }) {
  return <span className={`ui-skeleton ${className}`} style={{ width, height }} aria-hidden="true" />;
}
