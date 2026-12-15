import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../i18n/format.js';
import Button from '../../ui/Button.jsx';
import Dialog from '../../ui/Dialog.jsx';
import FormError from '../../ui/FormError.jsx';

// Mounted fresh for every add or edit, so it starts from that item's values.
// noValidate: the browser's messages are in its own language, so the server checks the values and its errors are shown.
export default function AdminFormDialog({ title, size, initialValues, Fields, submit, errorText, onSaved, onNotFound, onClose }) {
  const { t } = useTranslation();
  const formId = useId();
  const formRef = useRef(null);
  const saveRef = useRef(null);
  const [values, setValues] = useState(initialValues);
  const [error, setError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const fieldErrors = Object.fromEntries(Object.entries(error?.fields ?? {}).map(([field, code]) => [field, errorMessage(code)]));

  // A long form scrolls inside the dialog, so bring what went wrong into view and move focus to the first invalid field
  useEffect(() => {
    if (!error) return;
    const problem = formRef.current.querySelector('[aria-invalid="true"]') ?? formRef.current.firstElementChild;
    problem.scrollIntoView?.({ block: 'center' }); // jsdom has no scrolling
    problem.focus({ preventScroll: true }); // the error box can't take focus; as an alert it's read out anyway
  }, [error]);

  async function onSubmit(event) {
    event.preventDefault();
    saveRef.current.focus(); // locking the fields would drop the focus, and Esc with it
    setIsSaving(true);
    setError(null);
    try {
      await submit(values);
      onSaved();
    } catch (caught) {
      if (caught.code === 'not_found') return onNotFound(caught);
      setError(caught);
      setIsSaving(false);
    }
  }

  // Closing mid-save would hide whether the save went through
  const close = () => !isSaving && onClose();
  const actions = (
    <>
      <Button variant="outline" onClick={close}>{t('admin.resource.cancel')}</Button>
      <Button ref={saveRef} type="submit" form={formId} loading={isSaving}>{t('admin.resource.save')}</Button>
    </>
  );
  return (
    <Dialog open title={title} size={size} onClose={close} actions={actions} closeLabel={t('common.dismiss')}>
      <form ref={formRef} id={formId} className="admin__form" noValidate onSubmit={onSubmit}>
        {error && <FormError title={errorText(error)} />}
        {/* Typing during the save would be lost when the dialog closes */}
        <fieldset className="admin__fields" disabled={isSaving}>
          <Fields values={values} errors={fieldErrors} onChange={(field, value) => setValues((old) => ({ ...old, [field]: value }))} />
        </fieldset>
      </form>
    </Dialog>
  );
}
