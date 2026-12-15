import { useTranslation } from 'react-i18next';
import { useSession } from '../hooks/useSession.jsx';
import { errorMessage } from '../i18n/format.js';
import ErrorState from '../ui/ErrorState.jsx';

// For pages that need to know who is signed in, when reading the session failed: unknown is not signed out.
export default function SessionLoadError() {
  const { t } = useTranslation();
  const { error, refresh } = useSession();
  return (
    <section className="container section">
      <ErrorState titleAs="h1" title={t('session.loadFailedTitle')} onRetry={refresh} retryLabel={t('session.retry')}>
        {errorMessage(error.code)}
      </ErrorState>
    </section>
  );
}
