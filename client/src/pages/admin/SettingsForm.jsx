import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { updateAdminSettings } from '../../api/adminApi.js';
import LeaveGuard from '../../components/LeaveGuard.jsx';
import { useEventContent } from '../../hooks/useEventContent.jsx';
import { errorMessage } from '../../i18n/format.js';
import Button from '../../ui/Button.jsx';
import ConfirmDialog from '../../ui/ConfirmDialog.jsx';
import FormError from '../../ui/FormError.jsx';
import { useToast } from '../../ui/Toast.jsx';
import SettingsFields, { fieldId } from './SettingsFields.jsx';
import SettingsPreview from './SettingsPreview.jsx';
import { getChanges, toForm } from './settingsForm.js';

// What saving makes public, and so asks about first
const PUBLISHING_FLAGS = ['themeRevealed', 'leaderboardPublished'];
// The date checks have their own texts; every other code comes from the API
const DATE_ERRORS = {
  invalid_time: 'admin.settings.invalidTime',
  incomplete_date: 'admin.settings.incompleteDate',
  before_start: 'admin.settings.endBeforeStart',
};

export default function SettingsForm({ settings }) {
  const { t } = useTranslation();
  const showToast = useToast();
  const { refreshSettings } = useEventContent();
  const formRef = useRef(null);
  const [saved, setSaved] = useState(() => toForm(settings));
  const [values, setValues] = useState(saved);
  const [error, setError] = useState(null); // { code, fields } from the API or the date check
  const [isConfirming, setIsConfirming] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const changes = getChanges(values, saved);
  const isChanged = Object.keys(changes).length > 0;
  const publishing = PUBLISHING_FLAGS.filter((field) => changes[field] === true);
  // An error about edits that were all undone has nothing left to point at
  const shownError = isChanged ? error : null;
  const { fieldErrors, errorList } = describeFields(shownError, t);

  function submit(event) {
    event.preventDefault();
    if (isSaving) return;
    // A half-typed date reads as '', which would clear the stored one
    const halfTyped = [...formRef.current.elements].filter((input) => input.validity.badInput).map((input) => input.name);
    const skipped = Object.keys(changes).filter((field) => changes[field] === undefined);
    const unusable = [...halfTyped.map((field) => [field, 'incomplete_date']), ...skipped.map((field) => [field, 'invalid_time'])];
    if (unusable.length > 0) {
      setError({ code: 'validation_failed', fields: Object.fromEntries(unusable) });
    } else if (publishing.length > 0) {
      setIsConfirming(true);
    } else {
      save();
    }
  }

  async function save() {
    const sent = values;
    setIsConfirming(false);
    setIsSaving(true);
    setError(null);
    try {
      const fresh = toForm((await updateAdminSettings(changes)).settings);
      setSaved(fresh);
      // Show the server's version, but keep whatever was typed while the request was on its way
      setValues((now) => keepTyped(now, sent, fresh));
      refreshSettings(); // the header banner and the event facts show what was just saved
      showToast(t('admin.settings.saved'), { tone: 'success' });
    } catch (caught) {
      setError(caught);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form ref={formRef} className="admin-settings" noValidate onSubmit={submit} aria-label={t('admin.settings.title')}>
      <SettingsFields values={values} errors={fieldErrors} onChange={(field, value) => setValues((old) => ({ ...old, [field]: value }))} />
      <SettingsPreview values={values} />
      {shownError && <FormError title={errorMessage(shownError.code)} errors={errorList} />}
      <Button type="submit" loading={isSaving} disabled={!isChanged} className="admin-settings__save">
        {t('admin.settings.save')}
      </Button>
      <ConfirmDialog
        open={isConfirming}
        title={t('admin.settings.confirmTitle')}
        confirmLabel={t('admin.settings.confirm')}
        cancelLabel={t('admin.resource.cancel')}
        onConfirm={save}
        onCancel={() => setIsConfirming(false)}
      >
        {publishing.map((field) => <p key={field}>{t(`admin.settings.confirmText.${field}`)}</p>)}
      </ConfirmDialog>
      <LeaveGuard isBlocking={isChanged}>{t('admin.settings.unsaved')}</LeaveGuard>
    </form>
  );
}

// { field: code } from the API or the date check → the text for each input, and the summary's lines
function describeFields(error, t) {
  const fieldErrors = {};
  const errorList = [];
  for (const [field, code] of Object.entries(error?.fields ?? {})) {
    const message = DATE_ERRORS[code] ? t(DATE_ERRORS[code]) : errorMessage(code);
    fieldErrors[field] = message;
    errorList.push({ fieldId: fieldId(field), message: t('admin.settings.errorLine', { field: t(`admin.settings.fields.${field}`), message }) });
  }
  return { fieldErrors, errorList };
}

function keepTyped(now, sent, fresh) {
  return Object.fromEntries(Object.entries(now).map(([field, value]) => [field, value === sent[field] ? fresh[field] : value]));
}
