import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { handOver, removeMember } from '../../api/teamApi.js';
import { useFocusAfterRemoval } from '../../hooks/useFocusAfterRemoval.js';
import { personName } from '../../i18n/format.js';
import Button from '../../ui/Button.jsx';
import ConfirmDialog from '../../ui/ConfirmDialog.jsx';
import EmptyState from '../../ui/EmptyState.jsx';
import { useToast } from '../../ui/Toast.jsx';
import PersonLine from './PersonLine.jsx';
import { useTeamAction } from './useTeamAction.js';

// The leader removes members or hands the team over to one of them. Neither can be undone by the leader, so both ask first.
export default function Members({ team, onChange }) {
  const { t } = useTranslation();
  const showToast = useToast();
  const { send, reloadAfterError } = useTeamAction(onChange);
  const [pending, setPending] = useState(null); // { action: 'remove' | 'handOver', member } while the dialog is open
  const [isBusy, setIsBusy] = useState(false);
  const others = team.members.filter((member) => !member.isLeader);
  const rootRef = useRef(null);
  const markRemoving = useFocusAfterRemoval(rootRef, 'li');

  async function confirm() {
    const { action, member } = pending;
    setIsBusy(true);
    let failure = null;
    try {
      await send(() => (action === 'remove' ? removeMember(team.id, member.id) : handOver(team.id, member.id)));
    } catch (caught) {
      failure = caught;
    }
    // Closed before the reload, so focus is back on the row's button, or kept by TeamTools if the reload removes it
    setIsBusy(false);
    setPending(null);
    if (failure) {
      await reloadAfterError(failure); // a 404 can mean the member left meanwhile
      return;
    }
    showToast(t(`teamTools.members.${action}Done`, { name: personName(member) }), { tone: 'success' });
    await onChange();
  }

  function askRemove(member, button) {
    markRemoving(button);
    setPending({ action: 'remove', member });
  }

  const name = pending && personName(pending.member);
  return (
    <div ref={rootRef} tabIndex={-1} className="team-tools__stack">
      {others.length === 0 ? (
        <EmptyState title={t('teamTools.members.alone')} />
      ) : (
        <ul className="team-tools__list">
          {others.map((member) => (
            <PersonLine key={member.id} person={member}>
              <Button size="s" variant="outline" aria-label={t('teamTools.members.handOverFor', { name: personName(member) })} onClick={() => setPending({ action: 'handOver', member })}>
                {t('teamTools.members.handOver')}
              </Button>
              <Button size="s" variant="danger" aria-label={t('teamTools.members.removeFor', { name: personName(member) })} onClick={(event) => askRemove(member, event.currentTarget)}>
                {t('teamTools.members.remove')}
              </Button>
            </PersonLine>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={pending !== null}
        title={pending && t(`teamTools.members.${pending.action}Title`, { name })}
        confirmLabel={pending && t(`teamTools.members.${pending.action}`)}
        onConfirm={confirm}
        onCancel={() => setPending(null)}
        loading={isBusy}
      >
        <p>{pending && t(`teamTools.members.${pending.action}Text`, { name })}</p>
      </ConfirmDialog>
    </div>
  );
}
