import { startTransition, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { deleteTeam } from '../../api/teamApi.js';
import { useSession } from '../../hooks/useSession.jsx';
import { errorMessage } from '../../i18n/format.js';
import Button from '../../ui/Button.jsx';
import ConfirmDialog from '../../ui/ConfirmDialog.jsx';
import { useToast } from '../../ui/Toast.jsx';

// The leader deletes the team with its project; every member becomes teamless.
export default function DeleteTeam({ team, onFailed }) {
  const { t } = useTranslation();
  const { refresh, forgetTeam } = useSession();
  const navigate = useNavigate();
  const showToast = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const isDeletedRef = useRef(false);

  // Runs once the deletion has taken the team page away, and the dialog's opener with it: start the teams page at its
  // title (after the dialog's own cleanup, which makes the page focusable again), then load the session again
  useEffect(() => () => {
    if (!isDeletedRef.current) return;
    queueMicrotask(focusPageTitle);
    refresh();
  }, [refresh]);

  async function remove() {
    setIsDeleting(true);
    try {
      await deleteTeam(team.id);
    } catch (caught) {
      // A toast, not an alert here: after a 403 (no longer the leader) or a 404 (already deleted) the reload below
      // hides this section, and an error toast stays until it's dismissed
      showToast(errorMessage(caught.code), { tone: 'error' });
      setIsDeleting(false);
      setIsOpen(false);
      await onFailed();
      return;
    }
    isDeletedRef.current = true;
    showToast(t('teamTools.delete.done', { name: team.name }), { tone: 'success' });
    // In one render: the session drops the team even if the refresh fails, and the page goes with it
    startTransition(() => {
      forgetTeam();
      navigate('/teams');
    });
  }

  return (
    <div className="team-tools__stack">
      <p className="team-tools__text">{t('teamTools.delete.text')}</p>
      <div>
        <Button variant="danger" onClick={() => setIsOpen(true)}>{t('teamTools.delete.button')}</Button>
      </div>
      <ConfirmDialog
        open={isOpen}
        title={t('teamTools.delete.confirmTitle', { name: team.name })}
        confirmLabel={t('teamTools.delete.confirm')}
        cancelLabel={t('teamTools.cancel')}
        onConfirm={remove}
        onCancel={() => !isDeleting && setIsOpen(false)} // closing mid-delete would hide that it still happens
        loading={isDeleting}
      >
        <p>{t('teamTools.delete.confirmText')}</p>
      </ConfirmDialog>
    </div>
  );
}

// The teams page's title, made focusable (but kept out of the Tab order) since that page isn't ours to change
function focusPageTitle() {
  const title = document.querySelector('main h1');
  title?.setAttribute('tabindex', '-1');
  title?.focus();
}
