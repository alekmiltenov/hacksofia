import { useSession } from '../../hooks/useSession.jsx';
import { errorMessage } from '../../i18n/format.js';
import { useToast } from '../../ui/Toast.jsx';

// How every team tool changes something. `send` runs the request only if the account the page shows is still signed in,
// and throws account_changed if not.
//
// A failed action can mean the page is out of date: a 403 after someone else became the leader, a 404 for a
// member who left. `reloadAfterError` loads the team again, which hides the tools that no longer apply, alerts in them
// included, so the error goes in a toast. A dropped connection or a server error says nothing about the team, and a
// reload would then put its own error in place of the page and lose what was typed, so those get only the toast.
export function useTeamAction(reload) {
  const { user, checkSignedInAs } = useSession();
  const showToast = useToast();

  async function send(request) {
    await checkSignedInAs(user.id);
    return request();
  }

  async function reloadAfterError(error) {
    showToast(errorMessage(error.code), { tone: 'error' });
    if (error.status < 500) await reload();
  }

  return { send, reloadAfterError };
}
