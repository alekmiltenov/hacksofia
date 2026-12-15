import { useLayoutEffect } from 'react';
import { setShownAccount } from '../api/client.js';
import { useSession } from '../hooks/useSession.jsx';
import { errorMessage } from '../i18n/format.js';
import { useToast } from '../ui/Toast.jsx';

// Tells api/client.js whose account the pages show, so every change names it (client/README.md, "Who is signed in").
// When the server refuses one because someone else is signed in by now, the pages show that account and a toast says why.
export default function ShownAccount() {
  const { user, refresh } = useSession();
  const showToast = useToast();

  // In a layout effect, so it changes together with what's on screen: a press always names the account it was made under
  useLayoutEffect(() => {
    setShownAccount(
      user && {
        id: user.id,
        async onChanged() {
          await refresh();
          showToast(errorMessage('account_changed'), { tone: 'error' });
        },
      },
    );
  }, [user, refresh, showToast]);

  return null;
}
