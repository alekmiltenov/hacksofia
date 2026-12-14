import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { resetInviteLink } from '../../api/teamApi.js';
import { useSession } from '../../hooks/useSession.jsx';
import { errorMessage } from '../../i18n/format.js';
import Alert from '../../ui/Alert.jsx';
import Button from '../../ui/Button.jsx';
import ConfirmDialog from '../../ui/ConfirmDialog.jsx';
import Field from '../../ui/Field.jsx';
import TextInput from '../../ui/TextInput.jsx';
import { useToast } from '../../ui/Toast.jsx';

// The leader copies the team's secret invite link, or resets it so the old one stops working.
// The token is in the session's team (GET /api/me); the /join/:token page joins with it.
export default function InviteLink({ teamId }) {
  const { t } = useTranslation();
  const { team, refresh } = useSession();
  const showToast = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [error, setError] = useState(null);
  const link = `${window.location.origin}/join/${team.inviteToken}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      showToast(t('teamTools.inviteLink.copied'), { tone: 'success' });
    } catch {
      showToast(t('teamTools.inviteLink.copyFailed'), { tone: 'error' });
    }
  }

  async function reset() {
    setIsResetting(true);
    setError(null);
    try {
      await resetInviteLink(teamId);
      await refresh();
      showToast(t('teamTools.inviteLink.resetDone'), { tone: 'success' });
    } catch (caught) {
      setError(caught);
    } finally {
      setIsResetting(false);
      setIsOpen(false);
    }
  }

  return (
    <div className="team-tools__stack">
      <p className="team-tools__text">{t('teamTools.inviteLink.text')}</p>
      <Field id="team-invite-link" label={t('teamTools.inviteLink.label')}>
        <TextInput readOnly value={link} spellCheck={false} onFocus={(event) => event.target.select()} />
      </Field>
      {error && <Alert tone="error">{errorMessage(error.code)}</Alert>}
      <div className="team-tools__actions">
        <Button onClick={copy}>{t('teamTools.inviteLink.copy')}</Button>
        <Button variant="outline" onClick={() => setIsOpen(true)}>{t('teamTools.inviteLink.reset')}</Button>
      </div>
      <ConfirmDialog
        open={isOpen}
        title={t('teamTools.inviteLink.resetTitle')}
        confirmLabel={t('teamTools.inviteLink.resetConfirm')}
        cancelLabel={t('teamTools.cancel')}
        onConfirm={reset}
        onCancel={() => setIsOpen(false)}
        loading={isResetting}
      >
        <p>{t('teamTools.inviteLink.resetText')}</p>
      </ConfirmDialog>
    </div>
  );
}
