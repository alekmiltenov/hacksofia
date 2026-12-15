import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cancelInvitation, invite, listInvitations, listTeamlessPeople } from '../../api/teamApi.js';
import { useApi } from '../../hooks/useApi.js';
import { errorMessage, personName } from '../../i18n/format.js';
import Button from '../../ui/Button.jsx';
import ErrorState from '../../ui/ErrorState.jsx';
import Field from '../../ui/Field.jsx';
import Select from '../../ui/Select.jsx';
import Spinner from '../../ui/Spinner.jsx';
import PersonLine from './PersonLine.jsx';
import { useTeamAction } from './useTeamAction.js';

// The leader invites people without a team and sees or cancels the invitations still pending.
// memberCount reloads the people list when someone joins or leaves.
export default function Invitations({ teamId, memberCount, onChange }) {
  const { t } = useTranslation();
  const { send, reloadAfterError } = useTeamAction(onChange);
  const [version, setVersion] = useState(0); // bumped to load both lists again
  const { data, error, loading } = useApi(
    async () => {
      const [invitations, people] = await Promise.all([listInvitations(teamId), listTeamlessPeople()]);
      return { invitations, people };
    },
    [teamId, memberCount, version],
  );
  const [userId, setUserId] = useState('');
  const [busyId, setBusyId] = useState(null); // the invitee being invited, or the invitation being cancelled

  async function run(id, action) {
    // One action at a time, so a cancel can't free INVITE while an invitation is still being sent, and none while the
    // lists load again: a cancelled invitation is still there
    if (busyId || loading) return;
    setBusyId(id);
    try {
      await send(action);
    } catch (caught) {
      await reloadAfterError(caught);
    } finally {
      setBusyId(null);
      setVersion((v) => v + 1);
    }
  }

  function sendInvitation(event, invitee) {
    event.preventDefault();
    run(invitee, async () => {
      await invite(teamId, invitee);
      setUserId('');
    });
  }

  if (error) return <ErrorState title={t('teamTools.loadFailed')} onRetry={() => setVersion((v) => v + 1)} retryLabel={t('teamTools.retry')}>{errorMessage(error.code)}</ErrorState>;
  if (!data) return <Spinner label={t('teamTools.loading')} />;
  const invitedIds = new Set(data.invitations.map((item) => item.user.id));
  const options = data.people
    .filter((person) => !invitedIds.has(person.id))
    .map((person) => ({ value: person.id, label: [personName(person), person.school].filter(Boolean).join(' · ') }))
    .sort((a, b) => a.label.localeCompare(b.label));
  // The picked person may have left the list since (invited, joined a team): then nobody is picked
  const selected = options.some((option) => option.value === userId) ? userId : '';

  return (
    <div className="team-tools__stack">
      <form className="team-tools__inline" onSubmit={(event) => sendInvitation(event, selected)}>
        <Field id="team-invitee" label={t('teamTools.invitations.who')} hint={options.length === 0 ? t('teamTools.invitations.nobody') : undefined}>
          <Select options={options} placeholder={t('teamTools.invitations.pick')} value={selected} onChange={(event) => setUserId(event.target.value)} />
        </Field>
        <Button type="submit" disabled={!selected} loading={busyId === selected && selected !== ''}>{t('teamTools.invitations.invite')}</Button>
      </form>
      {data.invitations.length > 0 && (
        <ul className="team-tools__list" aria-label={t('teamTools.invitations.pending')}>
          {data.invitations.map((item) => (
            <PersonLine key={item.id} person={item.user}>
              <Button size="s" variant="outline" loading={busyId === item.id} onClick={() => run(item.id, () => cancelInvitation(item.id))}>
                {t('teamTools.invitations.cancel')}
              </Button>
            </PersonLine>
          ))}
        </ul>
      )}
    </div>
  );
}
