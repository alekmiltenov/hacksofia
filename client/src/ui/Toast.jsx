import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import Alert from './Alert.jsx';
import './Toast.css';

const ToastContext = createContext(null);
const VISIBLE_MS = 6000;

// The list is a polite live region that's always on the page, so screen readers announce each new toast.
// It sits directly in <body>, outside the app, so an open Dialog (which makes the app inert) leaves it working.
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const lastId = useRef(0);
  const isWindowFocused = useWindowFocus();

  const dismiss = useCallback((id) => setToasts((list) => list.filter((toast) => toast.id !== id)), []);
  const showToast = useCallback((message, { tone = 'info', title } = {}) => {
    lastId.current += 1;
    const toast = { id: lastId.current, message, tone, title };
    // The same message again takes the old one's place instead of piling up
    setToasts((list) => [...list.filter((shown) => shown.message !== message || shown.title !== title), toast]);
  }, []);

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      {createPortal(
        <div className="ui-toasts" aria-live="polite">
          {toasts.map((toast) => (
            <ToastItem key={toast.id} toast={toast} isWindowFocused={isWindowFocused} onDismiss={dismiss} />
          ))}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  );
}

/** The showToast(message, { tone, title }) function of the nearest ToastProvider. */
export function useToast() {
  const showToast = useContext(ToastContext);
  if (!showToast) throw new Error('useToast needs a <ToastProvider> around the app');
  return showToast;
}

// A timed toast waits while it's hovered or focused, and while the window is in the background, so nobody
// loses it mid-read or has its Dismiss button vanish under the keyboard. The full time restarts after.
function ToastItem({ toast, isWindowFocused, onDismiss }) {
  const { t } = useTranslation();
  const [isHovered, setIsHovered] = useState(false);
  const [hasFocus, setHasFocus] = useState(false);
  const isPaused = isHovered || hasFocus || !isWindowFocused;

  useEffect(() => {
    if (toast.tone === 'error' || isPaused) return undefined; // errors wait for the reader
    const timer = setTimeout(() => onDismiss(toast.id), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [toast, isPaused, onDismiss]);

  return (
    <Alert
      tone={toast.tone}
      title={toast.title}
      role={null}
      className="ui-toast"
      dismissLabel={t('common.dismiss')}
      onDismiss={() => onDismiss(toast.id)}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocus={() => setHasFocus(true)}
      onBlur={(e) => setHasFocus(e.currentTarget.contains(e.relatedTarget))}
    >
      {toast.message}
    </Alert>
  );
}

function useWindowFocus() {
  const [isFocused, setIsFocused] = useState(true);
  useEffect(() => {
    const onFocus = () => setIsFocused(true);
    const onBlur = () => setIsFocused(false);
    window.addEventListener('focus', onFocus);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('blur', onBlur);
    };
  }, []);
  return isFocused;
}
