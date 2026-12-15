import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getAdminSettings } from '../../api/adminApi.js';
import { useApi } from '../../hooks/useApi.js';
import { errorMessage } from '../../i18n/format.js';
import ErrorState from '../../ui/ErrorState.jsx';
import PageHeader from '../../ui/PageHeader.jsx';
import Spinner from '../../ui/Spinner.jsx';
import SettingsForm from './SettingsForm.jsx';

export default function AdminSettingsPage() {
  const { t } = useTranslation();
  const [attempt, setAttempt] = useState(0);
  const { data: settings, error } = useApi(getAdminSettings, [attempt]);

  return (
    <>
      <PageHeader eyebrow={t('admin.eyebrow')} title={t('admin.settings.title')} description={t('admin.settings.description')} />
      {error && (
        <ErrorState title={t('admin.settings.loadFailed')} retryLabel={t('common.retry')} onRetry={() => setAttempt(attempt + 1)}>
          {errorMessage(error.code)}
        </ErrorState>
      )}
      {!error && (settings ? <SettingsForm settings={settings} /> : <Spinner label={t('admin.loading')} />)}
    </>
  );
}
