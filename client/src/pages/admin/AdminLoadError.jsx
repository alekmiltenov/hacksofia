import { useTranslation } from 'react-i18next';
import ErrorState from '../../ui/ErrorState.jsx';

// A deploy deletes the old build's files, so a tab from before it can't load the admin area. A reload gets the new build.
export default function AdminLoadError() {
  const { t } = useTranslation();
  return (
    <section className="container section">
      <ErrorState titleAs="h1" title={t('admin.loadFailedTitle')} onRetry={() => window.location.reload()} retryLabel={t('common.retry')}>
        {t('admin.loadFailedText')}
      </ErrorState>
    </section>
  );
}
