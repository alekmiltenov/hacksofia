import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { getTeam } from '../../api/hackathonApi.js';
import { leaveTeam } from '../../api/teamApi.js';
import { useSession } from '../../hooks/useSession.jsx';
import Alert from '../../ui/Alert.jsx';
import Button from '../../ui/Button.jsx';
import ConfirmDialog from '../../ui/ConfirmDialog.jsx';
import { useToast } from '../../ui/Toast.jsx';
import { useTeamAction } from './useTeamAction.js';

// Any member can leave. A leader alone deletes the team by leaving; with others they must hand over first.
export default function LeaveTeam({ teamId, isLeader, isAlone, onFailed }) {
  const { t } = useTranslation();
  const { user, refresh } = useSession();
  const navigate = useNavigate();
  const showToast = useToast();
  const { send, reloadAfterError } = useTeamAction(onFailed);
  const [isOpen, setIsOpen] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [mustHandOver, setMustHandOver] = useState(false);
  const [isLastMember, setIsLastMember] = useState(false); // from the team as read just before asking

  // Members may have left or the leadership changed since the page loaded, so read the team again before warning.
  // The last member is always the leader, and the leader leaving alone deletes the team.
  async function askFirst() {
    setMustHandOver(false);
    setIsChecking(true);
    try {
      const team = await getTeam(teamId);
      setIsLastMember(team.members.length === 1 && team.members[0].id === user.id);
      setIsOpen(true);
    } catch (caught) {
      await reloadAfterError(caught);
    } finally {
      setIsChecking(false);
    }
  }

  async function leave() {
    setIsLeaving(true);
    try {
      await send(() => leaveTeam(teamId));
    } catch (caught) {
      setIsLeaving(false);
      setIsOpen(false);
      if (caught.code === 'leader_must_transfer') {
        setMustHandOver(true);
        await onFailed(); // they may lead the team only since the page loaded: then the hand-over tool isn't there yet
      } else {
        await reloadAfterError(caught);
      }
      return;
    }
    // The others may also have left while the dialog was open: only the team being gone says it was deleted
    const isDeleted = await getTeam(teamId).then(() => false, (caught) => caught.code === 'not_found');
    showToast(t(isDeleted ? 'teamTools.leave.deleted' : 'teamTools.leave.done'), { tone: 'success' });
    navigate('/teams');
    await refresh();
  }

  return (
    <div className="team-tools__stack">
      <p className="team-tools__text">{t(isLeader && isAlone ? 'teamTools.leave.aloneText' : 'teamTools.leave.text')}</p>
      {mustHandOver && <Alert tone="error" title={t('teamTools.leave.handOverTitle')}>{t('teamTools.leave.handOverText')}</Alert>}
      <div>
        <Button variant="danger" loading={isChecking} onClick={askFirst}>{t('teamTools.leave.button')}</Button>
      </div>
      <ConfirmDialog
        open={isOpen}
        title={t('teamTools.leave.confirmTitle')}
        confirmLabel={t('teamTools.leave.confirm')}
        cancelLabel={t('teamTools.cancel')}
        onConfirm={leave}
        onCancel={() => setIsOpen(false)}
        loading={isLeaving}
      >
        {isLastMember ? (
          <p>{t('teamTools.leave.aloneText')}</p>
        ) : (
          <>
            <p>{t('teamTools.leave.confirmText')}</p>
            <p>{t('teamTools.leave.ifLastText')}</p>
          </>
        )}
      </ConfirmDialog>
    </div>
  );
}
