import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import IconButton from './IconButton.jsx';
import { CloseIcon } from './icons.jsx';
import './Dialog.css';

const FOCUSABLE = 'a[href], button, input:not([type="hidden"]), select, textarea, [tabindex]';

// role="alertdialog" is for questions that need an answer (ConfirmDialog): no ×, and the text is its description.
export default function Dialog({
  open,
  onClose,
  title,
  children,
  actions,
  size = 'm',
  role = 'dialog',
  initialFocusRef,
  fallbackFocusRef,
}) {
  const { t } = useTranslation();
  const backdropRef = useRef(null);
  const panelRef = useRef(null);
  const titleId = useId();
  const bodyId = useId();
  useModal(open, backdropRef, panelRef, initialFocusRef, fallbackFocusRef);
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
    <div
      ref={backdropRef}
      className={`ui-dialog ui-dialog--${size}`}
      onMouseDown={(e) => e.target === e.currentTarget && e.preventDefault()}
    >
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
            <IconButton label={t('common.dismiss')} className="ui-dialog__close" onClick={onClose}><CloseIcon /></IconButton>
          )}
        </div>
        <div id={bodyId} className="ui-dialog__body">{children}</div>
        {actions && <div className="ui-dialog__actions">{actions}</div>}
      </div>
    </div>,
    document.body,
  );
}

/**
 * While open: everything else on the page is inert (no focus, no clicks, hidden from screen readers),
 * the page doesn't scroll, and focus starts inside. On close all of it is undone and focus goes back to the opener, or,
 * if the opener is gone by then (a menu that closed), to the nearest control before it that is still there.
 */
function useModal(open, backdropRef, panelRef, initialFocusRef, fallbackFocusRef) {
  useEffect(() => {
    if (!open) return undefined;
    const opener = document.activeElement;
    const controlsBefore = getControlsBefore(opener, backdropRef.current);
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    // Only touch what isn't inert yet, so a nested dialog leaves the outer dialog's work alone on close.
    // Toasts stay live: they must still be announced and dismissible while a dialog is open.
    const madeInert = [...document.body.children].filter(
      (el) => el !== backdropRef.current && !el.hasAttribute('inert') && !el.classList.contains('ui-toasts'),
    );
    madeInert.forEach((el) => el.setAttribute('inert', ''));

    const panel = panelRef.current;
    const first = tabbables(panel).find((el) => !el.classList.contains('ui-dialog__close'));
    (initialFocusRef?.current ?? first ?? panel).focus();
    return () => {
      madeInert.forEach((el) => el.removeAttribute('inert'));
      document.body.style.overflow = overflow;
      if (opener.isConnected) {
        opener.focus?.();
        return;
      }
      // Whatever removed the opener may place focus itself, in an effect of the same update: only if nobody did,
      // move to fallbackFocusRef's element, or the nearest control before the opener
      queueMicrotask(() => {
        if (document.activeElement === document.body) (fallbackFocusRef?.current ?? controlsBefore.find((el) => el.isConnected))?.focus();
      });
    };
  }, [open, backdropRef, panelRef, initialFocusRef, fallbackFocusRef]);
}

/** Tab from the last control goes to the first, Shift+Tab from the first goes to the last. */
function keepTabInside(event, panel) {
  // Read at keypress time: controls can appear, hide or get disabled while the dialog is open.
  const items = tabbables(panel);
  const index = items.indexOf(document.activeElement);
  let next;
  if (items.length === 0) next = panel;
  else if (event.shiftKey && index <= 0) next = items.at(-1);
  else if (!event.shiftKey && (index === -1 || index === items.length - 1)) next = items[0];
  if (!next) return; // the browser moves between the controls in between
  event.preventDefault();
  next.focus();
}

/** The page's controls that come before `opener` in Tab order, nearest first. */
function getControlsBefore(opener, backdrop) {
  const controls = tabbables(document.body).filter((el) => !backdrop.contains(el));
  return controls.slice(0, Math.max(controls.indexOf(opener), 0)).reverse();
}

/** The controls inside the panel that Tab can reach, in page order. */
function tabbables(panel) {
  return [...panel.querySelectorAll(FOCUSABLE)].filter((el) => el.tabIndex >= 0 && !el.disabled && isShown(el, panel));
}

function isShown(el, panel) {
  if (getComputedStyle(el).visibility === 'hidden') return false;
  for (let node = el; node !== panel; node = node.parentElement) {
    if (getComputedStyle(node).display === 'none') return false;
  }
  return true;
}
