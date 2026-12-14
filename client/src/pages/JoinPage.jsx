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

// An unknown or reset token is not_found; a malformed one is validation_failed. For the visitor both are a dead link.
const DEAD_LINK_CODES = ['not_found', 'validation_failed'];

// /join/:token, a team's invite link. A signed-in teamless participant with a complete profile joins at once and
// lands on the team page. Signed-out visitors sign in first and are brought back here (utils/afterSignIn.js).
export default function JoinPage() {
  const { t } = useTranslation();
  const { token } = useParams();
  const { pathname } = useLocation();
  const { user, isLoading } = useSession();

  useEffect(() => {
    if (!isLoading && !user) rememberAfterSignIn(pathname);
  }, [isLoading, user, pathname]);

  if (isLoading) return <PageMessage>{t('join.joining')}</PageMessage>;
  if (!user) {
    return (
      <section className="container section">
        <PageHeader eyebrow={t('join.eyebrow')} title={t('join.signInTitle')} description={t('join.signInText')} />
        <Button to="/#register">{t('join.signIn')}</Button>
      </section>
    );
  }
  return <JoinTeam key={token} token={token} />;
}

function JoinTeam({ token }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { team, refresh } = useSession();
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const startedAttempt = useRef(-1); // effects run twice in development (StrictMode): join once per attempt

  useEffect(() => {
    if (startedAttempt.current === attempt) return;
    startedAttempt.current = attempt;
    setError(null);
    joinWithInviteLink(token)
      .then(async (joined) => {
        await refresh();
        navigate(`/teams/${joined.id}`, { replace: true });
      })
      .catch(setError);
  }, [token, attempt, refresh, navigate]);

  if (!error) return <PageMessage>{t('join.joining')}</PageMessage>;

  const isDeadLink = DEAD_LINK_CODES.includes(error.code);
  const way = errorWay(error.code, team, t);
  const canRetry = !isDeadLink && !way;
  return (
    <section className="container section">
      <ErrorState
        titleAs="h1"
        title={t('join.failedTitle')}
        onRetry={canRetry ? () => setAttempt((n) => n + 1) : undefined}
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
