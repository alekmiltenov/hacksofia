import { useEffect, useState } from 'react';

// Browsers fire a longer timer (about 24.8 days) at once
const MAX_TIMER_DELAY = 2 ** 31 - 1;

// Whether the time `opensAt` has passed, and a new render the moment it does while the page is open; a far date waits in steps.
// Not set or in the future means no (AGENTS.md §8). The server checks the time anyway.
export function useHasOpened(opensAt) {
  const [now, setNow] = useState(Date.now);
  // It compares with the time this render used, so a cutoff that passed before the effect ran still updates the page.
  useEffect(() => {
    if (!opensAt || new Date(opensAt) <= now) return undefined;
    const wait = Math.max(new Date(opensAt) - Date.now(), 0);
    const timer = setTimeout(() => setNow(Date.now()), Math.min(wait, MAX_TIMER_DELAY));
    return () => clearTimeout(timer);
  }, [opensAt, now]);
  return Boolean(opensAt) && new Date(opensAt) <= now;
}
