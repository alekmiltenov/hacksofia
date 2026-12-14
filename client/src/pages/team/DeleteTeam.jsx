import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { deleteTeam } from '../../api/teamApi.js';
import { useSession } from '../../hooks/useSession.jsx';
import { errorMessage } from '../../i18n/format.js';
import Alert from '../../ui/Alert.jsx';
import Button from '../../ui/Button.jsx';
import ConfirmDialog from '../../ui/ConfirmDialog.jsx';
import { useToast } from '../../ui/Toast.jsx';

// The leader deletes the team with its project; every member becomes teamless.
export default function DeleteTeam({ team }) {
  const { t } = useTranslation();
  const { refresh } = useSession();
  const navigate = useNavigate();
  const showToast = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState(null);

  async function remove() {
    setIsDeleting(true);
    try {
      await deleteTeam(team.id);
    } catch (caught) {
      setError(caught);
      setIsDeleting(false);
      setIsOpen(false);
      return;
    }
    showToast(t('teamTools.delete.done', { name: team.name }), { tone: 'success' });
    navigate('/teams');
    await refresh();
  }

  return (
    <div className="team-tools__stack">
      <p className="team-tools__text">{t('teamTools.delete.text')}</p>
      {error && <Alert tone="error">{errorMessage(error.code)}</Alert>}
      <div>
        <Button variant="danger" onClick={() => { setError(null); setIsOpen(true); }}>{t('teamTools.delete.button')}</Button>
      </div>
      <ConfirmDialog
        open={isOpen}
        title={t('teamTools.delete.confirmTitle', { name: team.name })}
        confirmLabel={t('teamTools.delete.confirm')}
        cancelLabel={t('teamTools.cancel')}
        onConfirm={remove}
        onCancel={() => setIsOpen(false)}
        loading={isDeleting}
      >
        <p>{t('teamTools.delete.confirmText')}</p>
      </ConfirmDialog>
    </div>
  );
}
