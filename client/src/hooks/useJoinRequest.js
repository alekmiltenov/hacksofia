import { useState } from 'react';
import { cancelJoinRequest, requestToJoin } from '../api/hackathonApi.js';
import { useSession } from './useSession.jsx';

// The signed-in person's join request to one team: send it, see that it's pending (GET /api/me lists it), cancel it.
// `busy` is 'send' or 'cancel' while a call runs; `error` is the last call's ApiError.
export function useJoinRequest(teamId) {
  const { user, joinRequests, isLoading, refresh } = useSession();
  const pending = joinRequests.find((request) => request.team.id === teamId) ?? null;
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);

  async function run(action, call) {
    if (busy) return;
    setBusy(action);
    setError(null);
    try {
      await call();
    } catch (caught) {
      setError(caught);
    }
    await refresh(); // also after a failure: the leader may have answered the request meanwhile
    setBusy(null);
  }

  function send() {
    if (isLoading) return; // not known yet whether anyone is signed in
    if (!user) setError({ code: 'not_logged_in' });
    else if (!pending) run('send', () => requestToJoin(teamId));
  }

  return { pending, busy, error, send, cancel: () => run('cancel', () => cancelJoinRequest(pending.id)) };
}
