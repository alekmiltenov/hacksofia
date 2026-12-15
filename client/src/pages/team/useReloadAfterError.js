import { errorMessage } from '../../i18n/format.js';
import { useToast } from '../../ui/Toast.jsx';

// A failed leader action can mean the page is out of date: a 403 after someone else became the leader, a 404 for a
// member who left. Loading the team again hides the tools that no longer apply, alerts in them included, so the
// error goes in a toast. A dropped connection or a server error says nothing about the team, and a reload would then
// put its own error in place of the page and lose what was typed, so those get only the toast.
export function useReloadAfterError(reload) {
  const showToast = useToast();
  return async function reloadAfterError(error) {
    showToast(errorMessage(error.code), { tone: 'error' });
    if (error.status < 500) await reload();
  };
}
