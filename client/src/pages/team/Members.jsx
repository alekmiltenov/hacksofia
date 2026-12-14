import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { handOver, removeMember } from '../../api/teamApi.js';
import { errorMessage, personName } from '../../i18n/format.js';
import Button from '../../ui/Button.jsx';
import ConfirmDialog from '../../ui/ConfirmDialog.jsx';
import EmptyState from '../../ui/EmptyState.jsx';
import { useToast } from '../../ui/Toast.jsx';
import PersonLine from './PersonLine.jsx';

// The leader removes members or hands the team over to one of them. Neither can be undone by the leader, so both ask first.
export default function Members({ team, onChange }) {
  const { t } = useTranslation();
  const showToast = useToast();
  const [pending, setPending] = useState(null); // { action: 'remove' | 'handOver', member } while the dialog is open
  const [isBusy, setIsBusy] = useState(false);
  const others = team.members.filter((member) => !member.isLeader);

  async function confirm() {
    const { action, member } = pending;
    setIsBusy(true);
    try {
      if (action === 'remove') await removeMember(team.id, member.id);
      else await handOver(team.id, member.id);
      showToast(t(`teamTools.members.${action}Done`, { name: personName(member) }), { tone: 'success' });
    } catch (caught) {
      // A toast, not an alert here: after a 403 (no longer the leader) the reload below hides this section
      showToast(errorMessage(caught.code), { tone: 'error' });
    } finally {
      setIsBusy(false);
      setPending(null);
    }
    await onChange(); // also after an error: the member may have left meanwhile
  }

  if (others.length === 0) return <EmptyState title={t('teamTools.members.alone')} />;
  const name = pending && personName(pending.member);
  return (
    <div className="team-tools__stack">
      <ul className="team-tools__list">
        {others.map((member) => (
          <PersonLine key={member.id} person={member}>
            <Button size="s" variant="outline" aria-label={t('teamTools.members.handOverFor', { name: personName(member) })} onClick={() => setPending({ action: 'handOver', member })}>
              {t('teamTools.members.handOver')}
            </Button>
            <Button size="s" variant="danger" aria-label={t('teamTools.members.removeFor', { name: personName(member) })} onClick={() => setPending({ action: 'remove', member })}>
              {t('teamTools.members.remove')}
            </Button>
          </PersonLine>
        ))}
      </ul>
      <ConfirmDialog
        open={pending !== null}
        title={pending && t(`teamTools.members.${pending.action}Title`, { name })}
        confirmLabel={pending && t(`teamTools.members.${pending.action}`)}
        cancelLabel={t('teamTools.cancel')}
        onConfirm={confirm}
        onCancel={() => setPending(null)}
        loading={isBusy}
      >
        <p>{pending && t(`teamTools.members.${pending.action}Text`, { name })}</p>
      </ConfirmDialog>
    </div>
  );
}
