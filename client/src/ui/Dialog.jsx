import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import IconButton from './IconButton.jsx';
import { CloseIcon } from './icons.jsx';
import './Dialog.css';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// A modal window over the page. Controlled: show it with open, and close it in onClose (Esc and the × call it).
// While open: focus moves to the first control inside (not the ×), Tab stays inside, the page doesn't scroll,
// and on close focus goes back to whatever opened it. Don't use autoFocus inside; the first control gets focus.
// actions: the buttons along the bottom. size: s | m | l. On phones it's a sheet from the bottom.
// role="alertdialog" is for questions that need an answer (ConfirmDialog): no ×, and the text is its description.
export default function Dialog({ open, onClose, title, children, actions, size = 'm', role = 'dialog', closeLabel = 'Close' }) {
  const panelRef = useRef(null);
  const titleId = useId();
  const bodyId = useId();
  useModalFocus(open, panelRef);
  if (!open) return null;

  function onKeyDown(event) {
    if (event.key === 'Escape') {
      event.stopPropagation(); // only the top dialog closes
      onClose();
    } else if (event.key === 'Tab') {
      keepTabInside(event, panelRef.current);
    }
  }

  return createPortal(
    // pressing on the backdrop mustn't move focus out of the dialog
    <div className={`ui-dialog ui-dialog--${size}`} onMouseDown={(e) => e.target === e.currentTarget && e.preventDefault()}>
      <div
        ref={panelRef}
        className="ui-dialog__panel"
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={role === 'alertdialog' ? bodyId : undefined}
        tabIndex={-1}
        onKeyDown={onKeyDown}
      >
        <div className="ui-dialog__head">
          <h2 id={titleId} className="ui-dialog__title">{title}</h2>
          {role === 'dialog' && (
            <IconButton label={closeLabel} className="ui-dialog__close" onClick={onClose}><CloseIcon /></IconButton>
          )}
        </div>
        <div id={bodyId} className="ui-dialog__body">{children}</div>
        {actions && <div className="ui-dialog__actions">{actions}</div>}
      </div>
    </div>,
    document.body,
  );
}

/** Focus in on open, page scroll locked while open, focus back to the opener on close. */
function useModalFocus(open, panelRef) {
  useEffect(() => {
    if (!open) return undefined;
    const opener = document.activeElement;
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    const panel = panelRef.current;
    const first = [...panel.querySelectorAll(FOCUSABLE)].find((el) => !el.classList.contains('ui-dialog__close'));
    (first ?? panel).focus();
    return () => {
      document.body.style.overflow = overflow;
      opener?.focus?.();
    };
  }, [open, panelRef]);
}

/** Tab from the last control goes to the first, Shift+Tab from the first goes to the last. */
function keepTabInside(event, panel) {
  const items = [...panel.querySelectorAll(FOCUSABLE)];
  if (items.length === 0) {
    event.preventDefault();
    return;
  }
  const first = items[0];
  const last = items.at(-1);
  const active = document.activeElement;
  if (event.shiftKey && (active === first || active === panel)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}
