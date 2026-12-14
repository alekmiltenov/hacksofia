import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { answerJoinRequest, listJoinRequests } from '../../api/teamApi.js';
import { useApi } from '../../hooks/useApi.js';
import { errorMessage } from '../../i18n/format.js';
import Alert from '../../ui/Alert.jsx';
import Button from '../../ui/Button.jsx';
import EmptyState from '../../ui/EmptyState.jsx';
import ErrorState from '../../ui/ErrorState.jsx';
import Spinner from '../../ui/Spinner.jsx';
import PersonLine from './PersonLine.jsx';

// The leader accepts or declines pending join requests (GET /api/teams/:id/join-requests).
export default function JoinRequests({ teamId, onAnswered }) {
  const { t } = useTranslation();
  const [version, setVersion] = useState(0); // bumped to load the list again
  const { data: requests, error, loading } = useApi(() => listJoinRequests(teamId), [teamId, version]);
  const [busy, setBusy] = useState(null); // { id, choice } of the answer being sent
  const [answerError, setAnswerError] = useState(null);

  async function answer(requestId, choice) {
    if (busy) return; // one answer at a time; the buttons stay enabled so focus isn't lost
    setBusy({ id: requestId, choice });
    setAnswerError(null);
    try {
      await answerJoinRequest(requestId, choice);
      if (choice === 'accept') await onAnswered();
    } catch (caught) {
      setAnswerError(caught);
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
      {answerError && <Alert tone="error">{errorMessage(answerError.code)}</Alert>}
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
