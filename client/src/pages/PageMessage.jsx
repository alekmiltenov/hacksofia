import ErrorState from '../ui/ErrorState.jsx';
import Spinner from '../ui/Spinner.jsx';

// A whole page that is loading, or (with a title) couldn't load.
export default function PageMessage({ title, onRetry, children }) {
  return (
    <section className="container section" style={{ minHeight: '50vh' }}>
      {title ? (
        <ErrorState title={title} titleAs="h1" onRetry={onRetry}>{children}</ErrorState>
      ) : (
        <p className="font-mono" style={{ color: 'var(--grey-text)' }} role="status"><Spinner label={null} /> {children}</p>
      )}
    </section>
  );
}
