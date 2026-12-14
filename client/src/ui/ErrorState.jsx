import Button from './Button.jsx';
import EmptyState from './EmptyState.jsx';

// Something failed to load. Shows what happened and, with onRetry, a button to try again.
// role alert, so screen readers hear it as soon as it appears.
export default function ErrorState({ title, children, onRetry, retryLabel = 'Try again' }) {
  const retry = onRetry && <Button variant="outline" size="s" onClick={onRetry}>{retryLabel}</Button>;
  return (
    <EmptyState className="ui-state--error" role="alert" title={title} action={retry}>
      {children}
    </EmptyState>
  );
}
