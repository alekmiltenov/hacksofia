import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getAdminSettings, updateAdminSettings } from '../../api/adminApi.js';
import { useApi } from '../../hooks/useApi.js';
import { useEventContent } from '../../hooks/useEventContent.jsx';
import { errorMessage } from '../../i18n/format.js';
import Button from '../../ui/Button.jsx';
import ConfirmDialog from '../../ui/ConfirmDialog.jsx';
import ErrorState from '../../ui/ErrorState.jsx';
import Section from '../../ui/Section.jsx';
import Spinner from '../../ui/Spinner.jsx';
import { useToast } from '../../ui/Toast.jsx';

// Whether visitors see the leaderboard (the `leaderboardPublished` setting), changed only after confirming.
export default function ResultsPublishing() {
  const { t } = useTranslation();
  const showToast = useToast();
  const { refreshSettings } = useEventContent();
  const [attempt, setAttempt] = useState(0);
  const { data: settings, error } = useApi(getAdminSettings, [attempt]);
  const [savedState, setSavedState] = useState(null); // what the last publish or unpublish returned
  const [isConfirming, setIsConfirming] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const isPublished = savedState ?? settings?.leaderboardPublished;
  const action = isPublished ? 'unpublish' : 'publish';

  async function toggle() {
    setIsSaving(true);
    try {
      const saved = await updateAdminSettings({ leaderboardPublished: !isPublished });
      setSavedState(saved.settings.leaderboardPublished);
      refreshSettings(); // the nav and home page link to the leaderboard only once published
      showToast(t(`admin.results.${action}Done`), { tone: 'success' });
    } catch (caught) {
      showToast(errorMessage(caught.code), { tone: 'error' });
    }
    setIsConfirming(false);
    setIsSaving(false);
  }

  return (
    <Section title={t('admin.results.publishing')} className="admin__publishing">
      {error && (
        <ErrorState title={t('admin.results.statusFailed')} retryLabel={t('common.retry')} onRetry={() => setAttempt(attempt + 1)}>
          {errorMessage(error.code)}
        </ErrorState>
      )}
      {!error && isPublished === undefined && <Spinner label={t('admin.loading')} />}
      {!error && isPublished !== undefined && (
        <>
          <p className="admin__note">{t(isPublished ? 'admin.results.published' : 'admin.results.hidden')}</p>
          <div className="admin__buttons">
            <Button onClick={() => setIsConfirming(true)}>{t(`admin.results.${action}`)}</Button>
            <Button to="/leaderboard" variant="outline">{t('admin.results.view')}</Button>
          </div>
        </>
      )}
      <ConfirmDialog
        open={isConfirming}
        title={t(`admin.results.${action}Title`)}
        confirmLabel={t(`admin.results.${action}`)}
        cancelLabel={t('admin.resource.cancel')}
        loading={isSaving}
        onConfirm={toggle}
        onCancel={() => !isSaving && setIsConfirming(false)}
      >
        <p>{t(`admin.results.${action}Text`)}</p>
      </ConfirmDialog>
    </Section>
  );
}
