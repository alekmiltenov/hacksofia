import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useSession } from '../../hooks/useSession.jsx';
import { errorMessage } from '../../i18n/format.js';
import Alert from '../../ui/Alert.jsx';
import Badge from '../../ui/Badge.jsx';
import Button from '../../ui/Button.jsx';
import './JoinRequestPanel.css';

// The team page's way in for someone without a team: ask to join, or see and cancel the request already sent.
// `join` is useJoinRequest(teamId), shared with the open spots in the lineup.
export default function JoinRequestPanel({ join, isFull }) {
  const { t } = useTranslation();
  const { user, team, isLoading, error: sessionError } = useSession();
  const panelRef = useRef(null);
  const isPending = Boolean(join.pending);
  const wasPending = useRef(isPending);

  useEffect(() => {
    if (isPending === wasPending.current) return;
    wasPending.current = isPending;
    // The pressed button was replaced, so focus fell to the page: move it to what replaced it, which a screen reader reads
    if (document.activeElement !== document.body) return;
    panelRef.current?.querySelector(isPending ? '.join-request__pending' : 'button')?.focus();
  }, [isPending]);

  if (isLoading) return null;
  const action = joinAction({ join, isFull, user, hasTeam: Boolean(team), t });
  // A failed session read matters only where there's something to press: that may be out of date
  const error = join.error ?? (action && sessionError);
  if (!action && !error) return null;

  return (
    <div className="join-request" ref={panelRef}>
      {action}
      {error && (
        <Alert tone="error" className="join-request__error">
          {errorMessage(error.code)}
          {errorWay(error.code, team, t)}
        </Alert>
      )}
    </div>
  );
}

function joinAction({ join, isFull, user, hasTeam, t }) {
  if (join.pending) {
    return (
      <div className="join-request__pending" tabIndex={-1}>
        <Badge tone="outline">{t('team.join.pending')}</Badge>
        <p className="join-request__text">{t('team.join.pendingText')}</p>
        <Button variant="outline" size="s" loading={join.busy === 'cancel'} onClick={join.cancel}>{t('team.join.cancel')}</Button>
      </div>
    );
  }
  if (isFull || hasTeam) return null;
  if (!user) return <Button shadow to="/#register">{t('team.join.signIn')}</Button>;
  return <Button shadow loading={join.busy === 'send'} onClick={join.send}>{t('team.join.request')}</Button>;
}

/** Where to go after a failed request: the session and the team page were read again, so this follows them. */
function errorWay(code, team, t) {
  if (code === 'profile_incomplete') {
    return <Button variant="ghost" size="s" to="/account">{t('team.join.completeProfile')}</Button>;
  }
  if (code === 'already_in_team' && team) {
    return <Button variant="ghost" size="s" to={`/teams/${team.id}`}>{t('team.join.myTeam')}</Button>;
  }
  if (code === 'not_found') return <Button variant="ghost" size="s" to="/teams">{t('team.join.allTeams')}</Button>;
  return null;
}
