import Button from './Button.jsx';
import Dialog from './Dialog.jsx';

// "Are you sure?" before anything that can't be undone (delete a team, remove a member).
// Focus starts on Cancel, so an accidental Enter does no harm. loading: the confirm button shows it's working.
export default function ConfirmDialog({ open, title, children, confirmLabel, cancelLabel = 'Cancel', onConfirm, onCancel, loading = false }) {
  const actions = (
    <>
      <Button variant="outline" onClick={onCancel}>{cancelLabel}</Button>
      <Button variant="danger" loading={loading} onClick={onConfirm}>{confirmLabel}</Button>
    </>
  );
  return (
    <Dialog open={open} onClose={onCancel} title={title} actions={actions} size="s" role="alertdialog">
      {children}
    </Dialog>
  );
}
