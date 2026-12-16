import { useTranslation } from 'react-i18next';
import { useSession } from '../hooks/useSession.jsx';
import Badge from '../ui/Badge.jsx';

// How many notices, invitations and join requests wait in the account inbox; nothing when none do.
export default function PendingCount({ tone = 'outline' }) {
  const { t } = useTranslation();
  const { user, team, invitations, joinRequests } = useSession();
  const isPlaced = team !== null && user.placedInTeamId === team.id;
  const count = invitations.length + joinRequests.length + (isPlaced ? 1 : 0);
  if (count === 0) return null;
  return (
    <Badge tone={tone}>
      <span aria-hidden="true">{count}</span>
      <span className="visually-hidden">{t('account.inbox.pending', { count })}</span>
    </Badge>
  );
}
