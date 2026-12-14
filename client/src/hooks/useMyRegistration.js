import { useCallback, useEffect, useState } from 'react';

// Remembers the team this browser registered ({ teamId, personId }), so "My team" and "My badge" work.
// If your backend has logins, replace this with a call to your "current user" endpoint.

const STORAGE_KEY = 'hacksofia-registration';
const EVENT_NAME = 'hacksofia-registration-change';

export function useMyRegistration() {
  const [registration, setRegistration] = useState(read);

  useEffect(() => {
    const sync = () => setRegistration(read());
    window.addEventListener(EVENT_NAME, sync);
    return () => window.removeEventListener(EVENT_NAME, sync);
  }, []);

  const save = useCallback((value) => {
    try {
      if (value) localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
      else localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* storage blocked */
    }
    window.dispatchEvent(new Event(EVENT_NAME));
  }, []);

  return [registration, save];
}

function read() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? null;
  } catch {
    return null;
  }
}
