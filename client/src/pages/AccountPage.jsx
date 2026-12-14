import { useTranslation } from 'react-i18next';
import { useSession } from '../hooks/useSession.jsx';
import Button from '../ui/Button.jsx';
import EmptyState from '../ui/EmptyState.jsx';
import PageHeader from '../ui/PageHeader.jsx';
import Spinner from '../ui/Spinner.jsx';

// The profile step after sign-in. A placeholder until the profile form arrives (issue #143).
export default function AccountPage() {
  const { t } = useTranslation();
  const { user, isLoading } = useSession();

  if (isLoading) return <section className="container section"><Spinner label={t('account.loading')} /></section>;
  if (!user) {
    return (
      <section className="container section">
        <PageHeader eyebrow={t('account.eyebrow')} title={t('account.signedOutTitle')} />
        <Button to="/#register">{t('account.signIn')}</Button>
      </section>
    );
  }
  return (
    <section className="container section">
      <PageHeader eyebrow={t('account.eyebrow')} title={t('account.title')} description={t('account.signedInAs', { email: user.email })} />
      <EmptyState title={t('account.comingTitle')}>{t('account.comingText')}</EmptyState>
    </section>
  );
}
