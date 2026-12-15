import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { confirmSignInLink, getSignInLinkEmail } from '../api/hackathonApi.js';
import { useApi } from '../hooks/useApi.js';
import { usePageTitle } from '../hooks/usePageTitle.js';
import { useSession } from '../hooks/useSession.jsx';
import { errorMessage } from '../i18n/format.js';
import { takeAfterSignIn } from '../utils/afterSignIn.js';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import ErrorState from '../ui/ErrorState.jsx';
import PageHeader from '../ui/PageHeader.jsx';
import Spinner from '../ui/Spinner.jsx';
import './SignInConfirmPage.css';

// Where the sign-in email's link lands: /sign-in/confirm?token=…
// Mail services open links before people do, so opening this page never signs anyone in: only the button does.
// Showing the address stops someone from slipping their own link to a victim (server/API.md, "Email sign-in links").

// A malformed token gets validation_failed: for the visitor that's the same broken link
const BROKEN_LINK_CODES = ['invalid_sign_in_link', 'validation_failed'];

export default function SignInConfirmPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const session = useSession();
  const token = useSearchParams()[0].get('token') ?? '';
  const link = useApi(
    () => (token ? getSignInLinkEmail(token) : Promise.reject({ code: 'invalid_sign_in_link' })),
    [token],
  );
  const [isConfirming, setConfirming] = useState(false);
  const [confirmError, setConfirmError] = useState(null);
  const email = link.data;
  usePageTitle(t('signInConfirm.eyebrow')); // the heading isn't plain text: the address in it is marked up

  async function confirm() {
    setConfirming(true);
    setConfirmError(null);
    try {
      await confirmSignInLink(token);
    } catch (caught) {
      setConfirmError(caught);
      setConfirming(false);
      return;
    }
    const { user, team } = await session.refresh();
    const returnPath = user && takeAfterSignIn(); // an invite link opened before signing in
    if (returnPath) navigate(returnPath, { replace: true, state: { askFirst: true } });
    else if (user && !user.isProfileComplete) navigate('/account', { replace: true });
    else navigate(team ? `/teams/${team.id}` : '/teams', { replace: true });
  }

  if (link.loading || session.isLoading) {
    return <section className="container section sign-in-confirm"><Spinner label={t('signInConfirm.loading')} /></section>;
  }

  const error = link.error ?? confirmError;
  if (BROKEN_LINK_CODES.includes(error?.code)) {
    return (
      <section className="container section sign-in-confirm">
        <Card shadow>
          <PageHeader eyebrow={t('signInConfirm.eyebrow')} title={t('signInConfirm.brokenTitle')} description={t('signInConfirm.brokenText')} />
          <Button to="/#register">{t('signInConfirm.newLink')}</Button>
        </Card>
      </section>
    );
  }
  if (link.error) {
    return (
      <section className="container section sign-in-confirm">
        <ErrorState title={t('signInConfirm.loadFailed')} onRetry={link.reload}>
          {errorMessage(link.error.code)}
        </ErrorState>
      </section>
    );
  }

  const current = session.user?.email;
  return (
    <section className="container section sign-in-confirm">
      <Card shadow>
        <PageHeader
          eyebrow={t('signInConfirm.eyebrow')}
          title={<Trans i18nKey="signInConfirm.title" values={{ email }} components={{ email: <span className="sign-in-confirm__email" /> }} />}
          description={t('signInConfirm.description')}
        />
        {current && current !== email && (
          <Alert tone="warning" title={t('signInConfirm.otherAccountTitle', { current })}>
            {t('signInConfirm.otherAccount', { current, email })}
          </Alert>
        )}
        {current === email && <Alert tone="info">{t('signInConfirm.sameAccount')}</Alert>}
        {confirmError && <Alert tone="error">{errorMessage(confirmError.code)}</Alert>}
        <div className="sign-in-confirm__actions">
          <Button shadow loading={isConfirming} onClick={confirm}>{t('signInConfirm.confirm')}</Button>
          <Button variant="outline" to="/">{t('signInConfirm.cancel')}</Button>
        </div>
      </Card>
    </section>
  );
}
