import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { joinWithInviteLink } from '../api/hackathonApi.js';
import { useSession } from '../hooks/useSession.jsx';
import { errorMessage } from '../i18n/format.js';
import { rememberAfterSignIn } from '../utils/afterSignIn.js';
import Alert from '../ui/Alert.jsx';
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
// Only the first try joins by itself. Once it failed, or on coming Back to this history entry later, it takes a press.
export default function JoinPage() {
  const { t } = useTranslation();
  const { token } = useParams();
  const navigate = useNavigate();
  const { pathname, state } = useLocation();
  const { user, isLoading, error, refresh } = useSession();
  const [askFirst, setAskFirst] = useState(Boolean(state?.askFirst)); // how this entry was when the page opened
  const [joined, setJoined] = useState(null);

  useEffect(() => {
    if (!state?.askFirst) navigate(pathname, { replace: true, state: { askFirst: true } });
  }, [state, pathname, navigate]);

  // Rendered instead of calling navigate(), so someone who left while it was joining stays where they went
  if (joined) return <Navigate to={`/teams/${joined.id}`} replace />;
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
  return <JoinTeam key={token} token={token} askFirst={askFirst} onJoined={setJoined} onFailed={() => setAskFirst(true)} />;
}

function JoinTeam({ token, askFirst, onJoined, onFailed }) {
  const { t } = useTranslation();
  const { user, team, refresh, checkSignedInAs } = useSession();
  const [isJoining, setJoining] = useState(false);
  const [hasAccountChanged, setAccountChanged] = useState(false);
  const [error, setError] = useState(null);
  const hasStarted = useRef(false);

  // Opened while signed in: join at once. Effects run twice in development (StrictMode): join once.
  useEffect(() => {
    if (askFirst || hasStarted.current) return;
    hasStarted.current = true;
    join();
  }, []);

  // A button passes the person this screen showed. Another tab may have switched accounts since: then the screen
  // shows who is signed in now and asks again, instead of joining as someone it didn't name.
  async function join(shownUserId) {
    setJoining(true);
    setError(null);
    try {
      if (shownUserId) await checkSignedInAs(shownUserId);
      const joined = await joinWithInviteLink(token);
      await refresh();
      onJoined(joined);
    } catch (caught) {
      if (caught.code === 'account_changed') {
        setAccountChanged(true);
      } else {
        await refresh(); // a lapsed session turns this page into "Sign in first"; already_in_team needs the current team
        setError(caught);
      }
      onFailed();
      setJoining(false);
    }
  }

  if (error) {
    const isDeadLink = DEAD_LINK_CODES.includes(error.code);
    const way = errorWay(error.code, team, t);
    const canRetry = !isDeadLink && !way;
    return (
      <section className="container section">
        <ErrorState
          titleAs="h1"
          title={t('join.failedTitle')}
          onRetry={canRetry ? () => join(user.id) : undefined}
          retryLabel={t('join.retry')}
          action={way ?? <Button to="/teams">{t('join.allTeams')}</Button>}
        >
          {isDeadLink ? t('join.deadLink') : errorMessage(error.code)}
          {error.code === 'profile_incomplete' && <> {t('join.completeProfileText')}</>}
        </ErrorState>
      </section>
    );
  }
  if (!askFirst) return <PageMessage>{t('join.joining')}</PageMessage>;
  return (
    <section className="container section">
      <PageHeader
        eyebrow={t('join.eyebrow')}
        title={t('join.confirmTitle')}
        description={t('join.confirmAs', { email: user.email })}
      />
      {hasAccountChanged && <Alert tone="warning" className="join-page__notice">{errorMessage('account_changed')}</Alert>}
      <div className="join-page__actions">
        <Button shadow loading={isJoining} onClick={() => join(user.id)}>{t('join.confirm')}</Button>
        <Button variant="outline" to="/teams">{t('join.allTeams')}</Button>
      </div>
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
