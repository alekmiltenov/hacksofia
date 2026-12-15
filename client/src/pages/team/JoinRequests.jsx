import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { answerJoinRequest, listJoinRequests } from '../../api/teamApi.js';
import { useApi } from '../../hooks/useApi.js';
import { useFocusAfterRemoval } from '../../hooks/useFocusAfterRemoval.js';
import { errorMessage, personName } from '../../i18n/format.js';
import Button from '../../ui/Button.jsx';
import EmptyState from '../../ui/EmptyState.jsx';
import ErrorState from '../../ui/ErrorState.jsx';
import Spinner from '../../ui/Spinner.jsx';
import { useToast } from '../../ui/Toast.jsx';
import PersonLine from './PersonLine.jsx';
import { useTeamAction } from './useTeamAction.js';

// The leader accepts or declines pending join requests (GET /api/teams/:id/join-requests).
export default function JoinRequests({ teamId, onChange }) {
  const { t } = useTranslation();
  const showToast = useToast();
  const { send, reloadAfterError } = useTeamAction(onChange);
  const { data: requests, error, loading, reload } = useApi(() => listJoinRequests(teamId), [teamId]);
  const [busy, setBusy] = useState(null); // { id, choice } of the answer being sent
  const rootRef = useRef(null);
  const markRemoving = useFocusAfterRemoval(rootRef, 'li');

  async function answer(item, choice, button) {
    // One answer at a time, and none until the answered row is gone; the buttons stay enabled so focus isn't lost
    if (busy || loading) return;
    markRemoving(button);
    setBusy({ id: item.id, choice });
    try {
      await send(() => answerJoinRequest(item.id, choice));
      showToast(t(`teamTools.requests.${choice}Done`, { name: personName(item.user) }), { tone: 'success' });
      if (choice === 'accept') await onChange();
    } catch (caught) {
      await reloadAfterError(caught);
    } finally {
      setBusy(null);
      reload(); // also after an error: the request may have been answered or cancelled meanwhile
    }
  }

  const isBusy = (id, choice) => busy?.id === id && busy.choice === choice;

  if (error) return <ErrorState title={t('teamTools.loadFailed')} onRetry={reload}>{errorMessage(error.code)}</ErrorState>;
  if (!requests) return <Spinner label={t('teamTools.loading')} />;
  return (
    <div ref={rootRef} tabIndex={-1} className="team-tools__stack" aria-busy={loading}>
      {requests.length === 0 ? (
        <EmptyState title={t('teamTools.requests.empty')} />
      ) : (
        <ul className="team-tools__list">
          {requests.map((item) => (
            <PersonLine key={item.id} person={item.user}>
              <Button size="s" loading={isBusy(item.id, 'accept')} onClick={(event) => answer(item, 'accept', event.currentTarget)}>{t('teamTools.requests.accept')}</Button>
              <Button size="s" variant="outline" loading={isBusy(item.id, 'decline')} onClick={(event) => answer(item, 'decline', event.currentTarget)}>{t('teamTools.requests.decline')}</Button>
            </PersonLine>
          ))}
        </ul>
      )}
    </div>
  );
}
