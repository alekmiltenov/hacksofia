import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import Alert from './Alert.jsx';
import './Toast.css';

const ToastContext = createContext(null);
const VISIBLE_MS = 6000;

// Short messages after an action ("Saved", "Request sent"). Wrap the app once in <ToastProvider>, then:
//   const showToast = useToast();  showToast('Saved', { tone: 'success' });
// tone: info | success | warning | error (errors stay until dismissed). The list is a polite live region that's
// always on the page, so screen readers announce each new toast.
export function ToastProvider({ dismissLabel = 'Dismiss', children }) {
  const [toasts, setToasts] = useState([]);
  const lastId = useRef(0);

  const dismiss = useCallback((id) => setToasts((list) => list.filter((toast) => toast.id !== id)), []);
  const showToast = useCallback((message, { tone = 'info', title } = {}) => {
    lastId.current += 1;
    const toast = { id: lastId.current, message, tone, title };
    setToasts((list) => [...list, toast]);
  }, []);

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      <div className="ui-toasts" aria-live="polite">
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} dismissLabel={dismissLabel} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/** The showToast(message, { tone, title }) function of the nearest ToastProvider. */
export function useToast() {
  const showToast = useContext(ToastContext);
  if (!showToast) throw new Error('useToast needs a <ToastProvider> around the app');
  return showToast;
}

function ToastItem({ toast, dismissLabel, onDismiss }) {
  useEffect(() => {
    if (toast.tone === 'error') return undefined; // errors wait for the reader
    const timer = setTimeout(() => onDismiss(toast.id), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [toast, onDismiss]);

  return (
    <Alert
      tone={toast.tone}
      title={toast.title}
      role={null}
      className="ui-toast"
      dismissLabel={dismissLabel}
      onDismiss={() => onDismiss(toast.id)}
    >
      {toast.message}
    </Alert>
  );
}
