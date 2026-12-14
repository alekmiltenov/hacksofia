import { errorMessage } from '../../i18n/format.js';
import { useToast } from '../../ui/Toast.jsx';

// A failed leader action can mean the page is out of date: a 403 after someone else became the leader, a 404 for a
// member who left. Loading the team again hides the tools that no longer apply, alerts in them included, so the
// error goes in a toast.
export function useReloadAfterError(reload) {
  const showToast = useToast();
  return async function reloadAfterError(error) {
    showToast(errorMessage(error.code), { tone: 'error' });
    await reload();
  };
}
