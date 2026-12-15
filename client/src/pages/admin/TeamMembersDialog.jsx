import { useContext, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { addTeamMember, removeTeamMember } from '../../api/adminApi.js';
import { personName } from '../../i18n/format.js';
import Badge from '../../ui/Badge.jsx';
import Button from '../../ui/Button.jsx';
import ConfirmDialog from '../../ui/ConfirmDialog.jsx';
import Dialog from '../../ui/Dialog.jsx';
import Field from '../../ui/Field.jsx';
import Select from '../../ui/Select.jsx';
import { useToast } from '../../ui/Toast.jsx';
import { memberCount, showMemberError } from './memberChange.js';
import { ChoicesPending, TeamChoices } from './TeamFields.jsx';

// A team's members: remove one, or add anyone (a teamless user, or someone moved out of another team).
// team is the public team; TeamChoices has all accounts from GET /api/admin/users. onChanged reloads both.
export default function TeamMembersDialog({ team, onChanged, onClose }) {
  const { t } = useTranslation();
  const showToast = useToast();
  const { choices } = useContext(TeamChoices);
  const users = choices?.users ?? []; // none after a failed reload, when team is out of date too
  const [chosenId, setChosenId] = useState('');
  const [removing, setRemoving] = useState(null);
  const [isConfirmingMove, setIsConfirmingMove] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const selectRef = useRef(null);
  const hasChanged = useRef(false);
  // A choice or a question from the old lists doesn't wait for the new ones
  if (!choices && (chosenId || removing)) {
    setChosenId('');
    setRemoving(null);
    setIsConfirmingMove(false);
  }
  const chosen = users.find((user) => user.id === chosenId);
  const isMoveDeletingTeam = Boolean(chosen) && isSoloInTeam(chosen, users);
  const others = users.filter((user) => user.teamId !== team.id).sort((a, b) => (a.teamId ? 1 : 0) - (b.teamId ? 1 : 0)); // teamless first
  const options = others.map((user) => ({ value: user.id, label: userLabel(t, user) }));

  // After a change the pressed button is gone (REMOVE) or disabled (ADD) once the team reloads, which would drop focus
  // out of the dialog, and Esc with it. The same goes for TRY AGAIN after a failed reload. So focus goes to the person select.
  useEffect(() => {
    if (!selectRef.current) return; // the reload failed; a later one brings the select
    if (hasChanged.current || document.activeElement === document.body) selectRef.current.focus();
    hasChanged.current = false;
  }, [team]);

  async function change(action, run, successText) {
    setIsBusy(true);
    try {
      await run();
      showToast(successText, { tone: 'success' });
    } catch (caught) {
      showMemberError(showToast, caught, action);
      // A not_found means another admin deleted the team or the person, so the lists reload as after a change:
      // without the team this dialog closes, without the person it stays. Other errors change nothing.
      if (caught.code !== 'not_found') return;
    } finally {
      setIsBusy(false);
      setRemoving(null); // the toast says how it went
      setIsConfirmingMove(false);
    }
    setChosenId('');
    hasChanged.current = true;
    onChanged();
  }

  const add = () => change('move', () => addTeamMember(team.id, chosen.id), t('admin.teams.added', { name: personName(chosen), team: team.name }));
  const remove = () => change('remove', () => removeTeamMember(team.id, removing.id), t('admin.teams.removed', { name: personName(removing), team: team.name }));
  // Closing mid-change would hide whether it went through
  const close = () => !isBusy && onClose();

  return (
    <Dialog open title={t('admin.teams.membersTitle', { name: team.name })} onClose={close} closeLabel={t('common.dismiss')}>
      {!choices && <ChoicesPending />}
      {choices && (
        <>
          <p className="admin__note">{t('admin.teams.membersCount', { members: memberCount(team) })}</p>
          <ul className="admin__members">
            {team.members.map((member) => (
              <li key={member.id} className="admin__member">
                <span>
                  {personName(member)}
                  {member.id === team.leaderId && <> <Badge tone="outline">{t('admin.teams.leaderBadge')}</Badge></>}
                </span>
                <Button size="s" variant="danger" onClick={() => setRemoving(member)} disabled={isBusy}>{t('admin.teams.remove')}</Button>
              </li>
            ))}
          </ul>
          <div className="admin__add-member">
            <Field className="admin__add-field" label={t('admin.teams.addPerson')} hint={t('admin.teams.addPersonHint')}>
              <Select ref={selectRef} options={options} placeholder={t('admin.teams.choosePerson')} value={chosenId} onChange={(event) => setChosenId(event.target.value)} />
            </Field>
            <Button onClick={isMoveDeletingTeam ? () => setIsConfirmingMove(true) : add} disabled={!chosen} loading={isBusy && !removing}>
              {t('admin.teams.addMember')}
            </Button>
          </div>
        </>
      )}
      <ConfirmDialog
        open={isConfirmingMove}
        title={t('admin.teams.moveTitle', { team: chosen?.teamName })}
        confirmLabel={t('admin.teams.move')}
        cancelLabel={t('admin.resource.cancel')}
        loading={isBusy}
        onConfirm={add}
        onCancel={() => !isBusy && setIsConfirmingMove(false)}
      >
        <p>{isMoveDeletingTeam && t('admin.teams.moveDeletesTeam', { name: personName(chosen), team: chosen.teamName })}</p>
      </ConfirmDialog>
      <ConfirmDialog
        open={removing !== null}
        title={t('admin.teams.removeTitle')}
        confirmLabel={t('admin.teams.remove')}
        cancelLabel={t('admin.resource.cancel')}
        loading={isBusy}
        onConfirm={remove}
        onCancel={() => !isBusy && setRemoving(null)}
      >
        <p>{removing && t('admin.teams.removeText', { name: personName(removing), team: team.name })}</p>
      </ConfirmDialog>
    </Dialog>
  );
}

// "Ana · ana@example.com · Rakia" or "… · no team"
function userLabel(t, user) {
  return [personName(user), user.email, user.teamName ?? t('admin.teams.noTeam')].join(' · ');
}

// Moving the only member of a team deletes that team (server/API.md, "Admin team membership")
function isSoloInTeam(user, users) {
  return Boolean(user.teamId) && users.filter((other) => other.teamId === user.teamId).length === 1;
}
