import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { answerJoinRequest, listJoinRequests } from '../../api/teamApi.js';
import { useApi } from '../../hooks/useApi.js';
import { errorMessage } from '../../i18n/format.js';
import Button from '../../ui/Button.jsx';
import EmptyState from '../../ui/EmptyState.jsx';
import ErrorState from '../../ui/ErrorState.jsx';
import Spinner from '../../ui/Spinner.jsx';
import PersonLine from './PersonLine.jsx';
import { useTeamAction } from './useTeamAction.js';

// The leader accepts or declines pending join requests (GET /api/teams/:id/join-requests).
export default function JoinRequests({ teamId, onChange }) {
  const { t } = useTranslation();
  const { send, reloadAfterError } = useTeamAction(onChange);
  const [version, setVersion] = useState(0); // bumped to load the list again
  const { data: requests, error, loading } = useApi(() => listJoinRequests(teamId), [teamId, version]);
  const [busy, setBusy] = useState(null); // { id, choice } of the answer being sent

  async function answer(requestId, choice) {
    // One answer at a time, and none until the answered row is gone; the buttons stay enabled so focus isn't lost
    if (busy || loading) return;
    setBusy({ id: requestId, choice });
    try {
      await send(() => answerJoinRequest(requestId, choice));
      if (choice === 'accept') await onChange();
    } catch (caught) {
      await reloadAfterError(caught);
    } finally {
      setBusy(null);
      setVersion((v) => v + 1); // also after an error: the request may have been answered or cancelled meanwhile
    }
  }

  const isBusy = (id, choice) => busy?.id === id && busy.choice === choice;

  if (error) return <ErrorState title={t('teamTools.loadFailed')} onRetry={() => setVersion((v) => v + 1)} retryLabel={t('teamTools.retry')}>{errorMessage(error.code)}</ErrorState>;
  if (!requests) return <Spinner label={t('teamTools.loading')} />;
  return (
    <div className="team-tools__stack" aria-busy={loading}>
      {requests.length === 0 ? (
        <EmptyState title={t('teamTools.requests.empty')} />
      ) : (
        <ul className="team-tools__list">
          {requests.map((item) => (
            <PersonLine key={item.id} person={item.user}>
              <Button size="s" loading={isBusy(item.id, 'accept')} onClick={() => answer(item.id, 'accept')}>{t('teamTools.requests.accept')}</Button>
              <Button size="s" variant="outline" loading={isBusy(item.id, 'decline')} onClick={() => answer(item.id, 'decline')}>{t('teamTools.requests.decline')}</Button>
            </PersonLine>
          ))}
        </ul>
      )}
    </div>
  );
}
