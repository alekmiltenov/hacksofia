import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import SessionLoadError from '../../components/SessionLoadError.jsx';
import { useSession } from '../../hooks/useSession.jsx';
import Button from '../../ui/Button.jsx';
import PageHeader from '../../ui/PageHeader.jsx';
import Spinner from '../../ui/Spinner.jsx';

const ADMIN_ROLES = ['admin', 'master_admin'];

// Shows the admin area (children, lazy-loaded) only to admins. It sits outside the admin chunk, so nobody else downloads it.
// This only hides the screens: the backend checks every admin request itself.
export default function AdminGuard({ children }) {
  const { t } = useTranslation();
  const { user, isLoading, error } = useSession();

  if (isLoading) return <section className="container section"><Spinner label={t('admin.checking')} /></section>;
  if (!user && error) return <SessionLoadError />;
  if (!user) {
    return (
      <section className="container section">
        <PageHeader eyebrow={t('admin.eyebrow')} title={t('admin.signInTitle')} description={t('admin.signInText')} />
        <Button to="/#register">{t('admin.signIn')}</Button>
      </section>
    );
  }
  if (!isAdmin(user)) {
    return (
      <section className="container section">
        <PageHeader eyebrow={t('admin.eyebrow')} title={t('admin.forbiddenTitle')} description={t('admin.forbiddenText')} />
        <Button to="/" variant="outline">{t('common.backHome')}</Button>
      </section>
    );
  }
  // Keyed by account: another admin who signs in must not save what this one typed
  return <Suspense key={user.id} fallback={<section className="container section"><Spinner label={t('common.loading')} /></section>}>{children}</Suspense>;
}

export function isAdmin(user) {
  return ADMIN_ROLES.includes(user?.role);
}
