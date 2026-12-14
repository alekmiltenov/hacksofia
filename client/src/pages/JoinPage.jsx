import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { joinWithInviteLink } from '../api/hackathonApi.js';
import { useSession } from '../hooks/useSession.jsx';
import { errorMessage } from '../i18n/format.js';
import { rememberAfterSignIn } from '../utils/afterSignIn.js';
import Button from '../ui/Button.jsx';
import ErrorState from '../ui/ErrorState.jsx';
import PageHeader from '../ui/PageHeader.jsx';
import PageMessage from './PageMessage.jsx';
import './JoinPage.css';

// An unknown or reset token is not_found; a malformed one is validation_failed. For the visitor both are a dead link.
const DEAD_LINK_CODES = ['not_found', 'validation_failed'];

// /join/:token, a team's invite link. A signed-in teamless participant with a complete profile who opens it joins at
// once and lands on the team page. Signed-out visitors sign in first and are brought back here (utils/afterSignIn.js),
// and then press Join: whoever signs in next in this browser may not be the person who opened the link.
export default function JoinPage() {
  const { t } = useTranslation();
  const { token } = useParams();
  const { pathname, state } = useLocation();
  const { user, isLoading, error, refresh } = useSession();

  if (isLoading) return <PageMessage>{t('join.joining')}</PageMessage>;
  if (!user && error) {
    return (
      <section className="container section">
        <ErrorState titleAs="h1" title={t('join.sessionFailedTitle')} onRetry={refresh} retryLabel={t('join.retry')}>
          {errorMessage(error.code)}
        </ErrorState>
      </section>
    );
  }
  if (!user) {
    return (
      <section className="container section">
        <PageHeader eyebrow={t('join.eyebrow')} title={t('join.signInTitle')} description={t('join.signInText')} />
        <Button to="/#register" onClick={() => rememberAfterSignIn(pathname)}>{t('join.signIn')}</Button>
      </section>
    );
  }
  return <JoinTeam key={token} token={token} needsConfirm={Boolean(state?.afterSignIn)} />;
}

function JoinTeam({ token, needsConfirm }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, team, refresh } = useSession();
  const [error, setError] = useState(null);
  // Each try counts up; 0 waits for the Join button. Effects run twice in development (StrictMode): join once per try.
  const [attempt, setAttempt] = useState(needsConfirm ? 0 : 1);
  const startedAttempt = useRef(0);

  useEffect(() => {
    if (startedAttempt.current === attempt) return;
    startedAttempt.current = attempt;
    joinWithInviteLink(token)
      .then(async (joined) => {
        await refresh();
        navigate(`/teams/${joined.id}`, { replace: true });
      })
      .catch(async (caught) => {
        await refresh(); // a lapsed session turns this page into "Sign in first"; already_in_team needs the current team
        setError(caught);
      });
  }, [token, attempt, refresh, navigate]);

  function join() {
    setError(null);
    setAttempt((n) => n + 1);
  }

  if (!error && needsConfirm) {
    return (
      <section className="container section">
        <PageHeader
          eyebrow={t('join.eyebrow')}
          title={t('join.confirmTitle')}
          description={t('join.confirmText', { email: user.email })}
        />
        <div className="join-page__actions">
          <Button shadow loading={attempt > 0} onClick={join}>{t('join.confirm')}</Button>
          <Button variant="outline" to="/teams">{t('join.allTeams')}</Button>
        </div>
      </section>
    );
  }
  if (!error) return <PageMessage>{t('join.joining')}</PageMessage>;

  const isDeadLink = DEAD_LINK_CODES.includes(error.code);
  const way = errorWay(error.code, team, t);
  const canRetry = !isDeadLink && !way;
  return (
    <section className="container section">
      <ErrorState
        titleAs="h1"
        title={t('join.failedTitle')}
        onRetry={canRetry ? join : undefined}
        retryLabel={t('join.retry')}
        action={way ?? <Button to="/teams">{t('join.allTeams')}</Button>}
      >
        {isDeadLink ? t('join.deadLink') : errorMessage(error.code)}
        {error.code === 'profile_incomplete' && <> {t('join.completeProfileText')}</>}
      </ErrorState>
    </section>
  );
}

/** Where to go after a rule conflict, or null when trying again may help. */
function errorWay(code, team, t) {
  if (code === 'profile_incomplete') return <Button to="/account">{t('join.completeProfile')}</Button>;
  if (code === 'already_in_team' && team) return <Button to={`/teams/${team.id}`}>{t('join.myTeam')}</Button>;
  if (code === 'team_full' || code === 'already_in_team') return <Button to="/teams">{t('join.allTeams')}</Button>;
  return null;
}
