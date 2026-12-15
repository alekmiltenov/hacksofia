import { useTranslation } from 'react-i18next';
import Button from './Button.jsx';
import EmptyState from './EmptyState.jsx';

// role alert, so screen readers hear it as soon as it appears.
export default function ErrorState({ title, children, onRetry, action, className = '', ...props }) {
  const { t } = useTranslation();
  const retry = onRetry && <Button variant="outline" size="s" onClick={onRetry}>{t('common.retry')}</Button>;
  return (
    <EmptyState role="alert" {...props} className={`ui-state--error ${className}`} title={title} action={retry || action}>
      {children}
    </EmptyState>
  );
}
