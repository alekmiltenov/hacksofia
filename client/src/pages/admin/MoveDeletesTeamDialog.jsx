import { useTranslation } from 'react-i18next';
import ConfirmDialog from '../../ui/ConfirmDialog.jsx';

// Asked when the server says adding someone would delete the team they are alone in (move_deletes_team).
// move is { name, teamName } or null; the team name comes from the server's answer, not from a list.
export default function MoveDeletesTeamDialog({ move, loading, onConfirm, onCancel }) {
  const { t } = useTranslation();
  return (
    <ConfirmDialog
      open={move !== null}
      title={t('admin.teams.moveTitle', { team: move?.teamName })}
      confirmLabel={t('admin.teams.move')}
      cancelLabel={t('admin.resource.cancel')}
      loading={loading}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <p>{move && t('admin.teams.moveDeletesTeam', { name: move.name, team: move.teamName })}</p>
    </ConfirmDialog>
  );
}
