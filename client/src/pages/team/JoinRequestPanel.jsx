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
  const { user, team, isLoading } = useSession();
  if (isLoading) return null;
  const action = joinAction({ join, isFull, user, hasTeam: Boolean(team), t });
  if (!action && !join.error) return null;

  return (
    <div className="join-request">
      {action}
      {join.error && (
        <Alert tone="error" className="join-request__error">
          {errorMessage(join.error.code)}
          {join.error.code === 'profile_incomplete' && (
            <Button variant="ghost" size="s" to="/account">{t('team.join.completeProfile')}</Button>
          )}
        </Alert>
      )}
    </div>
  );
}

function joinAction({ join, isFull, user, hasTeam, t }) {
  if (join.pending) {
    return (
      <div className="join-request__pending">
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
