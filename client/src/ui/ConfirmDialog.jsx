import { useRef } from 'react';
import Button from './Button.jsx';
import Dialog from './Dialog.jsx';

// Focus starts on Cancel, even when the text has a link, so an accidental Enter does no harm.
export default function ConfirmDialog({ open, title, children, confirmLabel, cancelLabel = 'Cancel', onConfirm, onCancel, loading = false }) {
  const cancelRef = useRef(null);
  const actions = (
    <>
      <Button ref={cancelRef} variant="outline" onClick={onCancel}>{cancelLabel}</Button>
      <Button variant="danger" loading={loading} onClick={onConfirm}>{confirmLabel}</Button>
    </>
  );
  return (
    <Dialog open={open} onClose={onCancel} title={title} actions={actions} size="s" role="alertdialog" initialFocusRef={cancelRef}>
      {children}
    </Dialog>
  );
}
