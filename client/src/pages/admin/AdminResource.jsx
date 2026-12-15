import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useFocusAfterRemoval } from '../../hooks/useFocusAfterRemoval.js';
import { errorMessage } from '../../i18n/format.js';
import Button from '../../ui/Button.jsx';
import ConfirmDialog from '../../ui/ConfirmDialog.jsx';
import EmptyState from '../../ui/EmptyState.jsx';
import ErrorState from '../../ui/ErrorState.jsx';
import Field from '../../ui/Field.jsx';
import IconButton from '../../ui/IconButton.jsx';
import PageHeader from '../../ui/PageHeader.jsx';
import Table from '../../ui/Table.jsx';
import TextInput from '../../ui/TextInput.jsx';
import { useToast } from '../../ui/Toast.jsx';
import AdminFormDialog from './AdminFormDialog.jsx';

/**
 * One admin list page: search + sortable Table, add/edit in a Dialog form, delete after a ConfirmDialog.
 * How a section uses it: client/README.md, "Admin area". AdminTracksPage.jsx is the example.
 *
 * section  the i18n section `admin.<section>` with title, description, caption, add, addTitle, editTitle, deleteTitle and empty
 * canAdd   false when items can't be created here (no NEW button, so no `add` or `addTitle` text)
 * itemName(item) → the item's name, which screen readers say after EDIT and DELETE (a description, so the buttons keep their names)
 * deleteText(item) the ConfirmDialog's question; noMatches: optional text for a search or filter that matches nothing
 * load()   → the items; columns are Table columns (Edit and Delete are added)
 * searchText(item) → the text the search box matches
 * filter(item), filters: optional extra filters; `filters` are their controls, shown under the search
 * errorText(error, item) optional: the message for a failed save or delete, where errorMessage(error.code) says too
 *          little; item is null for a new one
 * toForm(item, items) → the form's values; item is null for a new one, items is the loaded list
 * Fields   component ({ values, errors, onChange(field, value) }) with the form's Fields
 * save(values, item) creates (item null) or updates; remove(item) deletes
 * dialogSize: the form Dialog's size, 'l' for side by side fields
 * onRetry()  optional: what TRY AGAIN runs after a failed load; by default it calls load() again. For a load() whose
 *          answer is already in hand, so calling it again sends no request.
 * reorder(items)   optional, for lists load() returns in a saved order: adds up and down buttons to each row and saves the
 *                  new order. Needs moveUp(item) and moveDown(item), the buttons' labels; leave the columns unsortable.
 */
export default function AdminResource({
  section,
  canAdd = true,
  itemName,
  deleteText,
  noMatches,
  moveUp,
  moveDown,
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
  onRetry,
  reorder,
}) {
  const { t } = useTranslation();
  const showToast = useToast();
  const text = (key) => t(`admin.${section}.${key}`);
  const [items, setItems] = useState(null); // null while loading
  const [loadError, setLoadError] = useState(null);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(null); // { item }, item null for a new one
  const [deleting, setDeleting] = useState(null);
  const [isDeleteBusy, setIsDeleteBusy] = useState(false);
  const isMoving = useRef(false);
  const latestReload = useRef(0);
  const movedBy = useRef(null); // the move button to focus again once the list reloads
  const baseId = useId();
  const tableRef = useRef(null);
  const markRemoving = useFocusAfterRemoval(tableRef, 'tbody tr');

  const reload = useCallback(async () => {
    const thisReload = ++latestReload.current;
    setLoadError(null);
    try {
      const loaded = await load();
      // A slower, older answer must not replace a newer one
      if (thisReload === latestReload.current) setItems(loaded);
    } catch (caught) {
      if (thisReload === latestReload.current) setLoadError(caught);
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

  function askDelete(item, button) {
    markRemoving(button);
    setDeleting(item);
  }

  async function confirmDelete() {
    setIsDeleteBusy(true);
    try {
      await remove(deleting);
      showToast(t('admin.resource.deleted'), { tone: 'success' });
      setDeleting(null);
      reload();
    } catch (caught) {
      if (caught.code === 'not_found') closeOutdated(caught, deleting);
      else showToast(errorText(caught, deleting), { tone: 'error' });
    } finally {
      setIsDeleteBusy(false);
    }
  }

  // Another admin removed it: the open dialog can only fail again, so it makes way for the current list
  function closeOutdated(error, item) {
    showToast(errorText(error, item), { tone: 'error' });
    setEditing(null);
    setDeleting(null);
    reload();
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
    render: (item) => {
      const nameId = `${baseId}-${item.id}`;
      return (
        <span className="admin__row-actions">
          {reorder && [-1, 1].map((step) => (
            <IconButton
              key={step}
              size="s"
              variant="outline"
              label={(step < 0 ? moveUp : moveDown)(item)}
              // among search matches "up" wouldn't say which place the item moves to
              disabled={needle !== '' || !items[items.indexOf(item) + step]}
              onClick={(event) => move(item, step, event.currentTarget)}
            >
              {step < 0 ? '↑' : '↓'}
            </IconButton>
          ))}
          <Button size="s" variant="outline" aria-describedby={nameId} onClick={() => setEditing({ item })}>{t('admin.resource.edit')}</Button>
          <Button size="s" variant="danger" aria-describedby={nameId} onClick={(event) => askDelete(item, event.currentTarget)}>{t('admin.resource.delete')}</Button>
          <span id={nameId} className="visually-hidden">{itemName(item)}</span>
        </span>
      );
    },
  };

  return (
    <>
      <PageHeader
        eyebrow={t('admin.eyebrow')}
        title={text('title')}
        description={text('description')}
        actions={canAdd && <Button disabled={items === null} onClick={() => setEditing({ item: null })}>{text('add')}</Button>}
      />
      {loadError ? (
        <ErrorState title={t('admin.resource.loadFailed')} onRetry={onRetry ?? reload}>
          {errorMessage(loadError.code)}
        </ErrorState>
      ) : (
        <>
          <Field label={t('admin.resource.search')} className="admin__search">
            <TextInput type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
          </Field>
          {filters}
          <Table
            ref={tableRef}
            tabIndex={-1}
            caption={text('caption')}
            columns={[...columns, actionsColumn]}
            rows={shownItems}
            loading={items === null}
            empty={<EmptyState title={items?.length ? (noMatches ?? t('admin.resource.noMatches')) : text('empty')} />}
          />
        </>
      )}
      {editing && (
        <AdminFormDialog
          title={editing.item ? text('editTitle') : text('addTitle')}
          size={dialogSize}
          initialValues={toForm(editing.item, items)}
          Fields={Fields}
          submit={(values) => save(values, editing.item)}
          errorText={(error) => errorText(error, editing.item)}
          onSaved={saved}
          onNotFound={(error) => closeOutdated(error, editing.item)}
          onClose={() => setEditing(null)}
        />
      )}
      <ConfirmDialog
        open={deleting !== null}
        title={text('deleteTitle')}
        confirmLabel={t('admin.resource.delete')}
        loading={isDeleteBusy}
        onConfirm={confirmDelete}
        onCancel={() => !isDeleteBusy && setDeleting(null)}
      >
        <p>{deleting && deleteText(deleting)}</p>
      </ConfirmDialog>
    </>
  );
}
