import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import Button from './Button.jsx';
import Dialog from './Dialog.jsx';

// cancelLabel is only for a question that needs other words, like STAY.
// Focus starts on Cancel, even when the text has a link, so an accidental Enter does no harm.
// fallbackFocusRef: where focus goes on close when the opener is gone, instead of the nearest control before it.
// While `loading`, the action is running and can't be taken back: Cancel and Esc do nothing.
export default function ConfirmDialog({ open, title, children, confirmLabel, cancelLabel, onConfirm, onCancel, loading = false, fallbackFocusRef }) {
  const { t } = useTranslation();
  const cancelRef = useRef(null);
  const cancel = () => !loading && onCancel();
  const actions = (
    <>
      <Button ref={cancelRef} variant="outline" onClick={cancel}>{cancelLabel ?? t('common.cancel')}</Button>
      <Button variant="danger" loading={loading} onClick={onConfirm}>{confirmLabel}</Button>
    </>
  );
  return (
    <Dialog open={open} onClose={cancel} title={title} actions={actions} size="s" role="alertdialog" initialFocusRef={cancelRef} fallbackFocusRef={fallbackFocusRef}>
      {children}
    </Dialog>
  );
}
