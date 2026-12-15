import { personErrorMessage } from '../../i18n/format.js';
import { useToast } from '../../ui/Toast.jsx';

// What a team tool does with a failed action. It can mean the page is out of date: a 403 after someone else became the
// leader, a 404 for a member who left. `reload` loads the team again, which hides the tools that no longer apply, alerts
// in them included, so the error goes in a toast.
export function useReloadAfterError(reload) {
  const showToast = useToast();

  return async function reloadAfterError(error) {
    showToast(personErrorMessage(error.code), { tone: 'error' });
    await reload();
  };
}
