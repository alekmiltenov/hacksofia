import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { acceptInvitation, cancelJoinRequest, declineInvitation, getTeam, updateMe } from '../../api/hackathonApi.js';
import { useApi } from '../../hooks/useApi.js';
import { useSession } from '../../hooks/useSession.jsx';
import { errorMessage } from '../../i18n/format.js';
import Alert from '../../ui/Alert.jsx';
import Button from '../../ui/Button.jsx';
import Card from '../../ui/Card.jsx';
import EmptyState from '../../ui/EmptyState.jsx';
import { useToast } from '../../ui/Toast.jsx';
import './Inbox.css';

const dismissPlacement = () => updateMe({ placedInTeamId: null });

// What waits for the person in GET /api/me: the team an admin put them in, invitations and their own join requests.
export default function Inbox({ onShowProfile, onLastAnswered }) {
  const { t } = useTranslation();
  const { user, team, invitations, joinRequests, refresh } = useSession();
  const placements = team !== null && user.placedInTeamId === team.id ? [{ id: team.id, team }] : [];
  const navigate = useNavigate();
  const showToast = useToast();
  const [pending, setPending] = useState(null); // the action being sent: { id, run }
  const [error, setError] = useState(null);
  const rootRef = useRef(null);
  const answeredAt = useRef(null); // the answered item's place in the inbox, for moving focus on once it's gone

  // The answered item leaves the list once the session is read again, taking the focused button with it: focus the
  // item now in its place (or the last one), or leave it to the page when none are left
  useEffect(() => {
    const index = answeredAt.current;
    const root = rootRef.current;
    if (pending || index === null) return;
    answeredAt.current = null;
    // Focus still on the page means the item is still there (the answer failed) or the person moved on meanwhile
    if (document.activeElement !== document.body) return;
    const items = root.querySelectorAll('.account-inbox__item');
    const next = items[Math.min(index, items.length - 1)];
    if (next) next.querySelector('button').focus();
    else onLastAnswered();
  }, [pending, onLastAnswered]);

  // One answer at a time: accepting one invitation cancels the others, so nothing else may be sent meanwhile.
  // The session is read again after a failure too: the item may have been cancelled or answered meanwhile.
  async function act(id, run, onDone) {
    if (pending) return;
    answeredAt.current = [...placements, ...invitations, ...joinRequests].findIndex((item) => item.id === id);
    setPending({ id, run });
    setError(null);
    try {
      await run(id);
      await refresh();
      onDone();
    } catch (caught) {
      setError(caught);
      await refresh();
    }
    setPending(null);
  }

  const button = (item, run, label, onDone, variant) => {
    const isRunning = pending?.id === item.id && pending.run === run;
    return (
      <Button
        size="s"
        variant={variant}
        loading={isRunning}
        disabled={pending !== null && !isRunning}
        onClick={() => act(item.id, run, onDone)}
        aria-label={t(`account.inbox.${label}Label`, { team: item.team.name })}
      >
        {t(`account.inbox.${label}`)}
      </Button>
    );
  };

  return (
    <div ref={rootRef} className="account-inbox">
      {error && (
        <Alert tone="error">
          <p>{errorMessage(error.code)}</p>
          {error.code === 'profile_incomplete' && (
            <div><Button variant="outline" size="s" onClick={onShowProfile}>{t('account.inbox.openProfile')}</Button></div>
          )}
        </Alert>
      )}
      {placements.length === 0 && invitations.length === 0 && joinRequests.length === 0 && (
        <EmptyState title={t('account.inbox.emptyTitle')}>{t('account.inbox.emptyText')}</EmptyState>
      )}
      <ItemList title={t('account.inbox.placement')} items={placements}>
        {(item) => button(item, dismissPlacement, 'dismiss', () => showToast(t('account.inbox.dismissed'), { tone: 'success' }), 'outline')}
      </ItemList>
      <ItemList title={t('account.inbox.invitations')} items={invitations}>
        {(item) => (
          <>
            {button(item, acceptInvitation, 'accept', () => navigate(`/teams/${item.team.id}`))}
            {button(item, declineInvitation, 'decline', () => showToast(t('account.inbox.declined'), { tone: 'success' }), 'outline')}
          </>
        )}
      </ItemList>
      <ItemList title={t('account.inbox.joinRequests')} items={joinRequests}>
        {(item) => button(item, cancelJoinRequest, 'cancel', () => showToast(t('account.inbox.cancelled'), { tone: 'success' }), 'outline')}
      </ItemList>
    </div>
  );
}

function ItemList({ title, items, children }) {
  if (items.length === 0) return null;
  return (
    <div className="account-inbox__group">
      <h3 className="account-inbox__title">{title}</h3>
      <ul className="account-inbox__list">
        {items.map((item) => (
          <Card as="li" key={item.id} className="account-inbox__item">
            <Team team={item.team} />
            <div className="account-inbox__actions">{children(item)}</div>
          </Card>
        ))}
      </ul>
    </div>
  );
}

// GET /me names the team; the member count comes from the public team. If that fails, the count is left out.
function Team({ team }) {
  const { t } = useTranslation();
  const { data } = useApi(() => getTeam(team.id), [team.id]);
  return (
    <div>
      <Link to={`/teams/${team.id}`} className="account-inbox__team">{team.name}</Link>
      {data && <p className="account-inbox__members">{t('account.inbox.members', { count: data.members.length })}</p>}
    </div>
  );
}
