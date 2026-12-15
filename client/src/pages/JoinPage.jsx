import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation, useParams } from 'react-router-dom';
import { joinWithInviteLink } from '../api/hackathonApi.js';
import SessionLoadError from '../components/SessionLoadError.jsx';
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

// /join/:token, a team's invite link. Opening it sends nothing: a signed-in teamless participant with a complete profile
// sees which account joins and presses JOIN THE TEAM, and lands on the team page. No approval by the leader is needed.
// Signed-out visitors sign in first and are brought back here (utils/afterSignIn.js), and someone with an incomplete
// profile is sent to complete it first; saving it brings them back here the same way.
export default function JoinPage() {
  const { t } = useTranslation();
  const { token } = useParams();
  const { pathname } = useLocation();
  const { user, isLoading, error } = useSession();
  const [joined, setJoined] = useState(null);

  // Rendered instead of calling navigate(), so someone who left while it was joining stays where they went
  if (joined) return <Navigate to={`/teams/${joined.id}`} replace />;
  if (isLoading) return <PageMessage>{t('join.loading')}</PageMessage>;
  if (!user && error) return <SessionLoadError />;
  if (!user) {
    return (
      <section className="container section">
        <PageHeader eyebrow={t('join.eyebrow')} title={t('join.signInTitle')} description={t('join.signInText')} />
        <Button to="/#register" onClick={() => rememberAfterSignIn(pathname)}>{t('join.signIn')}</Button>
      </section>
    );
  }
  if (!user.isProfileComplete) {
    return (
      <section className="container section">
        <PageHeader eyebrow={t('join.eyebrow')} title={t('join.profileTitle')} description={t('join.profileText')} />
        <Button to="/account" onClick={() => rememberAfterSignIn(pathname)}>{t('join.completeProfile')}</Button>
      </section>
    );
  }
  return <JoinTeam key={token} token={token} onJoined={setJoined} />;
}

function JoinTeam({ token, onJoined }) {
  const { t } = useTranslation();
  const { user, team, refresh } = useSession();
  const [isJoining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState(null);
  // Someone who already has a team isn't asked: joining could only fail. While it joins, the team is the one they joined.
  const error = joinError ?? (team && !isJoining ? { code: 'already_in_team' } : null);

  async function join() {
    setJoining(true);
    setJoinError(null);
    try {
      const joined = await joinWithInviteLink(token);
      await refresh();
      onJoined(joined);
    } catch (caught) {
      // For account_changed the screen already shows who is signed in now: it only asks again, naming that person
      if (caught.code !== 'account_changed') {
        await refresh(); // already_in_team needs the current team
        setJoinError(caught);
      }
      setJoining(false);
    }
  }

  if (error) {
    const isDeadLink = DEAD_LINK_CODES.includes(error.code);
    const way = errorWay(error.code, team, t);
    const canRetry = !isDeadLink && !way; // TRY AGAIN first asks, naming who is signed in by then
    return (
      <section className="container section">
        <ErrorState
          titleAs="h1"
          title={t('join.failedTitle')}
          onRetry={canRetry ? () => setJoinError(null) : undefined}
          action={way ?? <Button to="/teams">{t('join.allTeams')}</Button>}
        >
          {isDeadLink ? t('join.deadLink') : errorMessage(error.code)}
        </ErrorState>
      </section>
    );
  }
  return (
    <section className="container section">
      <PageHeader
        eyebrow={t('join.eyebrow')}
        title={t('join.confirmTitle')}
        description={t('join.confirmAs', { email: user.email })}
      />
      <div className="join-page__actions">
        <Button shadow loading={isJoining} onClick={join}>{t('join.confirm')}</Button>
        <Button variant="outline" to="/teams">{t('join.allTeams')}</Button>
      </div>
    </section>
  );
}

/** Where to go after a rule conflict, or null when trying again may help. */
function errorWay(code, team, t) {
  if (code === 'already_in_team' && team) return <Button to={`/teams/${team.id}`}>{t('join.myTeam')}</Button>;
  if (code === 'team_full' || code === 'already_in_team') return <Button to="/teams">{t('join.allTeams')}</Button>;
  return null;
}
