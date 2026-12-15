import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ApiError } from '../api/client.js';
import { getMe, signOut as requestSignOut } from '../api/hackathonApi.js';
import { forgetAfterSignIn } from '../utils/afterSignIn.js';

// Who is signed in, read from GET /api/me and shared by the whole site (see client/README.md). It is read again
// whenever the tab is shown, so every page must cope with it changing while open.
// Call refresh() after anything that changes it: signing in, saving the profile, joining or leaving a team.

const SIGNED_OUT = { user: null, team: null, joinRequests: [], invitations: [] };
const SessionContext = createContext(null);

export function SessionProvider({ children }) {
  const [me, setMe] = useState(null); // null until the first answer
  const [error, setError] = useState(null);

  const refresh = useCallback(async () => {
    try {
      const next = await getMe();
      setMe(next);
      setError(null);
      return next;
    } catch (caught) {
      // Unknown means signed out for the UI; `error` lets a page say why
      setMe((current) => current ?? SIGNED_OUT);
      setError(caught);
      return SIGNED_OUT;
    }
  }, []);

  const signOut = useCallback(async () => {
    await requestSignOut();
    forgetAfterSignIn(); // an invite link remembered in this browser isn't for the next person
    setMe(SIGNED_OUT);
    await refresh();
  }, [refresh]);

  // Right before a button acts for the person a page shows: another tab may have switched accounts since.
  // Reads the session again, so the page shows who is signed in now. Returns it, or throws account_changed for anyone else.
  const checkSignedInAs = useCallback(async (userId) => {
    const next = await getMe(); // a failure is thrown, as the action's own request would have failed
    setMe(next);
    setError(null);
    if (next.user?.id !== userId) throw new ApiError(null, 'account_changed', 'Signed in as someone else');
    return next;
  }, []);

  // After the team is deleted: drop it at once, so a failed refresh can't keep pointing at it
  const forgetTeam = useCallback(() => setMe((current) => current && { ...current, team: null }), []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Coming back to a tab shows what happened meanwhile. A failed read keeps what the page shows, so nobody is signed out on screen.
  useEffect(() => {
    async function readAgain() {
      if (document.visibilityState !== 'visible') return;
      try {
        setMe(await getMe());
        setError(null);
      } catch {
        /* the next read will do */
      }
    }
    document.addEventListener('visibilitychange', readAgain);
    return () => document.removeEventListener('visibilitychange', readAgain);
  }, []);

  const value = useMemo(
    () => ({ ...(me ?? SIGNED_OUT), isLoading: me === null, error, refresh, signOut, checkSignedInAs, forgetTeam }),
    [me, error, refresh, signOut, checkSignedInAs, forgetTeam],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

/**
 * { user, team, joinRequests, invitations, isLoading, error, refresh, signOut, checkSignedInAs, forgetTeam }.
 * `user` is null when signed out.
 */
export function useSession() {
  return useContext(SessionContext);
}
