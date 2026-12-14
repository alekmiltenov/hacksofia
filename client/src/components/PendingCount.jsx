import { useTranslation } from 'react-i18next';
import { useSession } from '../hooks/useSession.jsx';
import Badge from '../ui/Badge.jsx';

// How many invitations and join requests wait in the account inbox; nothing when none do.
export default function PendingCount({ tone = 'outline' }) {
  const { t } = useTranslation();
  const { invitations, joinRequests } = useSession();
  const count = invitations.length + joinRequests.length;
  if (count === 0) return null;
  return (
    <Badge tone={tone}>
      <span aria-hidden="true">{count}</span>
      <span className="visually-hidden">{t('account.inbox.pending', { count })}</span>
    </Badge>
  );
}
