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
import IconButton from '../../ui/IconButton.jsx';
import PageHeader from '../../ui/PageHeader.jsx';
import Table from '../../ui/Table.jsx';
import TextInput from '../../ui/TextInput.jsx';
import { useToast } from '../../ui/Toast.jsx';

/**
 * One admin list page: search + sortable Table, add/edit in a Dialog form, delete after a ConfirmDialog.
 * How a section uses it: client/README.md, "Admin area". AdminTracksPage.jsx is the example.
 *
 * texts    { title, description, caption, add, addTitle, editTitle, deleteTitle, deleteText(item), empty,
 *            saveErrors? { code: text } where a save error needs more than the shared message }
 * load()   → the items; columns are Table columns (Edit and Delete are added)
 * searchText(item) → the text the search box matches
 * toForm(item, items) → the form's values; item is null for a new one, items is the loaded list
 * Fields   component ({ values, errors, onChange(field, value) }) with the form's Fields
 * save(values, item) creates (item null) or updates; remove(item) deletes
 * dialogSize: the form Dialog's size, 'l' for side by side fields
 * reorder(items)   optional, for lists load() returns in a saved order: adds up and down buttons to each row and saves the
 *                  new order. Needs texts.moveUp(item) and texts.moveDown(item); leave the columns unsortable.
 */
export default function AdminResource({ texts, load, columns, searchText, toForm, Fields, dialogSize, save, remove, reorder }) {
  const { t } = useTranslation();
  const showToast = useToast();
  const [items, setItems] = useState(null); // null while loading
  const [loadError, setLoadError] = useState(null);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(null); // { item }, item null for a new one
  const [deleting, setDeleting] = useState(null);
  const [isDeleteBusy, setIsDeleteBusy] = useState(false);
  const isMoving = useRef(false);
  const movedBy = useRef(null); // the move button to focus again once the list reloads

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

  useEffect(() => {
    const button = movedBy.current;
    movedBy.current = null;
    // At the top or bottom it's now disabled: the other arrow is beside it (up first, then down)
    if (button?.disabled) (button.previousElementSibling ?? button.nextElementSibling).focus();
    else button?.focus();
  }, [items]);

  async function move(item, step, button) {
    if (isMoving.current) return;
    isMoving.current = true;
    const ordered = [...items];
    const from = ordered.indexOf(item);
    [ordered[from], ordered[from + step]] = [ordered[from + step], item];
    try {
      await reorder(ordered);
    } catch (caught) {
      showToast(errorMessage(caught.code), { tone: 'error' });
    }
    movedBy.current = button;
    await reload();
    isMoving.current = false;
  }

  async function confirmDelete() {
    setIsDeleteBusy(true);
    try {
      await remove(deleting);
      showToast(t('admin.resource.deleted'), { tone: 'success' });
      setDeleting(null);
      reload();
    } catch (caught) {
      showToast(errorMessage(caught.code), { tone: 'error' });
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
  const shownItems = (items ?? []).filter((item) => searchText(item).toLocaleLowerCase().includes(needle));
  const actionsColumn = {
    key: 'actions',
    label: t('admin.resource.actions'),
    align: 'end',
    render: (item) => (
      <span className="admin__row-actions">
        {reorder && [-1, 1].map((step) => (
          <IconButton
            key={step}
            size="s"
            variant="outline"
            label={(step < 0 ? texts.moveUp : texts.moveDown)(item)}
            // among search matches "up" wouldn't say which place the item moves to
            disabled={needle !== '' || !items[items.indexOf(item) + step]}
            onClick={(event) => move(item, step, event.currentTarget)}
          >
            {step < 0 ? '↑' : '↓'}
          </IconButton>
        ))}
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
        actions={<Button onClick={() => setEditing({ item: null })}>{texts.add}</Button>}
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
          <Table
            caption={texts.caption}
            columns={[...columns, actionsColumn]}
            rows={shownItems}
            loading={items === null}
            loadingLabel={t('admin.loading')}
            empty={<EmptyState title={items?.length ? t('admin.resource.noMatches') : texts.empty} />}
          />
        </>
      )}
      {editing && (
        <FormDialog
          title={editing.item ? texts.editTitle : texts.addTitle}
          size={dialogSize}
          saveErrors={texts.saveErrors}
          initialValues={toForm(editing.item, items ?? [])}
          Fields={Fields}
          submit={(values) => save(values, editing.item)}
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
function FormDialog({ title, size, saveErrors, initialValues, Fields, submit, onSaved, onClose }) {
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
      <form ref={formRef} id={formId} className="admin__form" onSubmit={onSubmit}>
        {error && <FormError title={saveErrors?.[error.code] ?? errorMessage(error.code)} />}
        <Fields values={values} errors={fieldErrors} onChange={(field, value) => setValues((old) => ({ ...old, [field]: value }))} />
      </form>
    </Dialog>
  );
}
