import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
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

  const started = useRef(0); // reads are numbered as they start
  const shown = useRef(0); // the number of the newest answer on screen

  // Reads can finish out of order, or after the person signed out or another tab changed the account:
  // an answer or a failure older than what is on screen is dropped.
  const read = useCallback(async (isQuiet) => {
    started.current += 1;
    const number = started.current;
    try {
      const next = await getMe();
      if (number > shown.current) {
        shown.current = number;
        setMe(next);
        setError(null);
      }
      return next;
    } catch (caught) {
      // Unknown means signed out for the UI; `error` lets a page say why. A quiet read keeps what is shown.
      if (number > shown.current && !isQuiet) {
        setMe((current) => current ?? SIGNED_OUT);
        setError(caught);
      }
      return SIGNED_OUT;
    }
  }, []);

  // Pages pass it as an event handler, so it takes no argument
  const refresh = useCallback(() => read(false), [read]);

  const signOut = useCallback(async () => {
    await requestSignOut();
    forgetAfterSignIn(); // an invite link remembered in this browser isn't for the next person
    shown.current = started.current; // a read still on its way from before must not bring the account back
    setMe(SIGNED_OUT);
    await refresh();
  }, [refresh]);

  // After the team is deleted: drop it at once, so a failed refresh or an older read can't keep pointing at it
  const forgetTeam = useCallback(() => {
    shown.current = started.current;
    setMe((current) => current && { ...current, team: null });
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Coming back to a tab shows what happened meanwhile. A failed read keeps what the page shows, so nobody is signed out on screen.
  useEffect(() => {
    function readAgain() {
      if (document.visibilityState === 'visible') read(true);
    }
    document.addEventListener('visibilitychange', readAgain);
    return () => document.removeEventListener('visibilitychange', readAgain);
  }, [read]);

  const value = useMemo(
    () => ({ ...(me ?? SIGNED_OUT), isLoading: me === null, error, refresh, signOut, forgetTeam }),
    [me, error, refresh, signOut, forgetTeam],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

/**
 * { user, team, joinRequests, invitations, isLoading, error, refresh, signOut, forgetTeam }.
 * `user` is null when signed out.
 */
export function useSession() {
  return useContext(SessionContext);
}
