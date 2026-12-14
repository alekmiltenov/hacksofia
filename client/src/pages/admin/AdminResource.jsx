import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../i18n/format.js';
import Button from '../../ui/Button.jsx';
import ConfirmDialog from '../../ui/ConfirmDialog.jsx';
import Dialog from '../../ui/Dialog.jsx';
import EmptyState from '../../ui/EmptyState.jsx';
import ErrorState from '../../ui/ErrorState.jsx';
import Field from '../../ui/Field.jsx';
import FormError from '../../ui/FormError.jsx';
import PageHeader from '../../ui/PageHeader.jsx';
import Table from '../../ui/Table.jsx';
import TextInput from '../../ui/TextInput.jsx';
import { useToast } from '../../ui/Toast.jsx';

/**
 * One admin list page: search + sortable Table, add/edit in a Dialog form, delete after a ConfirmDialog.
 * How a section uses it: client/README.md, "Admin area". AdminTracksPage.jsx is the example.
 *
 * texts    { title, description, caption, add, addTitle, editTitle, deleteTitle, deleteText(item), empty, noMatches? }
 *          leave out `add` when items can't be created here
 * load()   → the items; columns are Table columns (Edit and Delete are added)
 * searchText(item) → the text the search box matches
 * filter(item), filters: optional extra filters; `filters` are their controls, shown under the search
 * errorText(error, item) optional: the message for a failed save or delete, where errorMessage(error.code) says too
 *          little; item is null for a new one
 * toForm(item)     → the form's values; item is null for a new one
 * Fields   component ({ values, errors, onChange(field, value) }) with the form's Fields
 * save(values, item) creates (item null) or updates; remove(item) deletes
 * dialogSize: the form Dialog's size, 'l' for side by side fields
 */
export default function AdminResource({
  texts,
  load,
  columns,
  searchText,
  filter = () => true,
  filters = null,
  toForm,
  Fields,
  dialogSize,
  save,
  remove,
  errorText = (error) => errorMessage(error.code),
}) {
  const { t } = useTranslation();
  const showToast = useToast();
  const [items, setItems] = useState(null); // null while loading
  const [loadError, setLoadError] = useState(null);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(null); // { item }, item null for a new one
  const [deleting, setDeleting] = useState(null);
  const [isDeleteBusy, setIsDeleteBusy] = useState(false);

  const reload = useCallback(async () => {
    setLoadError(null);
    try {
      setItems(await load());
    } catch (caught) {
      setLoadError(caught);
    }
  }, [load]);

  useEffect(() => {
    reload();
  }, [reload]);

  async function confirmDelete() {
    setIsDeleteBusy(true);
    try {
      await remove(deleting);
      showToast(t('admin.resource.deleted'), { tone: 'success' });
      setDeleting(null);
      reload();
    } catch (caught) {
      showToast(errorText(caught, deleting), { tone: 'error' });
    } finally {
      setIsDeleteBusy(false);
    }
  }

  function saved() {
    setEditing(null);
    showToast(t('admin.resource.saved'), { tone: 'success' });
    reload();
  }

  const needle = query.trim().toLocaleLowerCase();
  const shownItems = (items ?? []).filter((item) => filter(item) && searchText(item).toLocaleLowerCase().includes(needle));
  const actionsColumn = {
    key: 'actions',
    label: t('admin.resource.actions'),
    align: 'end',
    render: (item) => (
      <span className="admin__row-actions">
        <Button size="s" variant="outline" onClick={() => setEditing({ item })}>{t('admin.resource.edit')}</Button>
        <Button size="s" variant="danger" onClick={() => setDeleting(item)}>{t('admin.resource.delete')}</Button>
      </span>
    ),
  };

  return (
    <>
      <PageHeader
        eyebrow={t('admin.eyebrow')}
        title={texts.title}
        description={texts.description}
        actions={texts.add && <Button onClick={() => setEditing({ item: null })}>{texts.add}</Button>}
      />
      {loadError ? (
        <ErrorState title={t('admin.resource.loadFailed')} retryLabel={t('admin.retry')} onRetry={reload}>
          {errorMessage(loadError.code)}
        </ErrorState>
      ) : (
        <>
          <Field label={t('admin.resource.search')} className="admin__search">
            <TextInput type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
          </Field>
          {filters}
          <Table
            caption={texts.caption}
            columns={[...columns, actionsColumn]}
            rows={shownItems}
            loading={items === null}
            loadingLabel={t('admin.loading')}
            empty={<EmptyState title={items?.length ? (texts.noMatches ?? t('admin.resource.noMatches')) : texts.empty} />}
          />
        </>
      )}
      {editing && (
        <FormDialog
          title={editing.item ? texts.editTitle : texts.addTitle}
          size={dialogSize}
          initialValues={toForm(editing.item)}
          Fields={Fields}
          submit={(values) => save(values, editing.item)}
          errorText={(error) => errorText(error, editing.item)}
          onSaved={saved}
          onClose={() => setEditing(null)}
        />
      )}
      <ConfirmDialog
        open={deleting !== null}
        title={texts.deleteTitle}
        confirmLabel={t('admin.resource.delete')}
        cancelLabel={t('admin.resource.cancel')}
        loading={isDeleteBusy}
        onConfirm={confirmDelete}
        onCancel={() => !isDeleteBusy && setDeleting(null)}
      >
        <p>{deleting && texts.deleteText(deleting)}</p>
      </ConfirmDialog>
    </>
  );
}

// Mounted fresh for every add or edit, so it starts from that item's values.
function FormDialog({ title, size, initialValues, Fields, submit, errorText, onSaved, onClose }) {
  const { t } = useTranslation();
  const formId = useId();
  const formRef = useRef(null);
  const [values, setValues] = useState(initialValues);
  const [error, setError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const fieldErrors = Object.fromEntries(Object.entries(error?.fields ?? {}).map(([field, code]) => [field, errorMessage(code)]));

  // A long form scrolls inside the dialog, so bring what went wrong into view
  useEffect(() => {
    if (!error) return;
    const problem = formRef.current.querySelector('[aria-invalid="true"]') ?? formRef.current.firstElementChild;
    problem.scrollIntoView?.({ block: 'center' }); // jsdom has no scrolling
  }, [error]);

  async function onSubmit(event) {
    event.preventDefault();
    setIsSaving(true);
    setError(null);
    try {
      await submit(values);
      onSaved();
    } catch (caught) {
      setError(caught);
      setIsSaving(false);
    }
  }

  // Closing mid-save would hide whether the save went through
  const close = () => !isSaving && onClose();
  const actions = (
    <>
      <Button variant="outline" onClick={close}>{t('admin.resource.cancel')}</Button>
      <Button type="submit" form={formId} loading={isSaving}>{t('admin.resource.save')}</Button>
    </>
  );
  return (
    <Dialog open title={title} size={size} onClose={close} actions={actions} closeLabel={t('common.dismiss')}>
      {/* The page's save() and the server check the values and their errors show at the fields; the browser's own
          required check would block saving a change to someone whose profile still has empty required fields */}
      <form ref={formRef} id={formId} className="admin__form" noValidate onSubmit={onSubmit}>
        {error && <FormError title={errorText(error)} />}
        <Fields values={values} errors={fieldErrors} onChange={(field, value) => setValues((old) => ({ ...old, [field]: value }))} />
      </form>
    </Dialog>
  );
}
