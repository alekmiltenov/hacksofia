import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { deleteMe } from '../../api/hackathonApi.js';
import { useSession } from '../../hooks/useSession.jsx';
import { errorMessage } from '../../i18n/format.js';
import Alert from '../../ui/Alert.jsx';
import Button from '../../ui/Button.jsx';
import ConfirmDialog from '../../ui/ConfirmDialog.jsx';
import { useToast } from '../../ui/Toast.jsx';
import { removeAvatarDraft } from './useAvatarDraft.js';

// The danger zone: DELETE /api/me, after a confirm step.
export default function DeleteAccount() {
  const { t } = useTranslation();
  const { user, team, refresh, signOut, checkSignedInAs } = useSession();
  const navigate = useNavigate();
  const showToast = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState(null);

  async function remove() {
    setIsDeleting(true);
    try {
      await checkSignedInAs(user.id); // another tab may have switched accounts: this one must not delete someone else's
      await deleteMe();
    } catch (caught) {
      // The page now shows the other account, so a message here would be lost
      if (caught.code === 'account_changed') showToast(errorMessage(caught.code), { tone: 'error' });
      else setError(caught);
      setIsDeleting(false);
      setIsOpen(false);
      return;
    }
    removeAvatarDraft(user.id);
    navigate('/');
    showToast(t('account.delete.done'), { tone: 'success' });
    // The server already ended the session; if signing out fails, reading it again still shows nobody
    await signOut().catch(refresh);
  }

  const mustHandOver = error?.code === 'leader_must_transfer';
  return (
    <div className="account-danger">
      <p className="account-danger__text">{t('account.delete.text')}</p>
      {error && (
        <Alert tone="error" className="account-danger__error" title={mustHandOver ? t('account.delete.handOverTitle') : undefined}>
          <p>{mustHandOver ? t('account.delete.handOverText') : errorMessage(error.code)}</p>
          {mustHandOver && team && <div><Button to={`/teams/${team.id}`} variant="outline" size="s">{t('account.delete.openTeam')}</Button></div>}
        </Alert>
      )}
      <Button variant="danger" onClick={() => { setError(null); setIsOpen(true); }}>{t('account.delete.button')}</Button>
      <ConfirmDialog
        open={isOpen}
        title={t('account.delete.confirmTitle')}
        confirmLabel={t('account.delete.confirm')}
        onConfirm={remove}
        onCancel={() => setIsOpen(false)}
        loading={isDeleting}
      >
        <p>{t('account.delete.confirmText')}</p>
      </ConfirmDialog>
    </div>
  );
}
