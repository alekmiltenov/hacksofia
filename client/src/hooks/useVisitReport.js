import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { sendVisitReport } from '../api/hackathonApi.js';

const FIRST_REPORT_MS = 5000;
const IDLE_MS = 60_000; // after a minute without a move, nobody is reading

// The parts of the home page and the FAQ carry data-section; every other page counts as a whole.
const PAGE_SECTIONS = new Map([
  ['teams', 'teamsPage'],
  ['mentors', 'mentorsPage'],
  ['leaderboard', 'leaderboardPage'],
  ['hackers', 'hackerPage'],
  ['account', 'accountPage'],
  ['join', 'joinPage'],
  ['sign-in', 'signInPage'],
  ['privacy', 'legalPage'],
  ['rules', 'legalPage'],
]);

// Counts the seconds each section is on screen and reports them for the admins' statistics: after a few seconds, and
// whenever the tab is hidden or left. Nothing is saved in the browser; what the server keeps is in server/API.md, "Visits".
export function useVisitReport() {
  const { pathname } = useLocation();
  const path = useRef(pathname);
  path.current = pathname;

  useEffect(() => {
    const origin = getOrigin(); // the address loses its ?utm_source= on the next page
    let seconds = {};
    let hasInteracted = false;
    let hasReported = false;
    let lastMove = Date.now();

    function noteMove() {
      lastMove = Date.now();
    }
    function noteClick(event) {
      if (event.target.closest('a, button, input, select, summary')) hasInteracted = true;
    }
    function countSecond() {
      if (document.visibilityState === 'hidden' || Date.now() - lastMove > IDLE_MS) return;
      const section = getSection(path.current);
      if (section) seconds[section] = (seconds[section] ?? 0) + 1;
    }
    function report() {
      if (hasReported && Object.keys(seconds).length === 0) return;
      sendVisitReport({ ...origin, hasInteracted, seconds });
      hasReported = true;
      seconds = {};
    }
    function reportWhenHidden() {
      if (document.visibilityState === 'hidden') report();
    }

    const moves = ['pointerdown', 'pointermove', 'keydown', 'scroll'];
    moves.forEach((name) => window.addEventListener(name, noteMove, { passive: true }));
    document.addEventListener('click', noteClick, true);
    document.addEventListener('visibilitychange', reportWhenHidden);
    window.addEventListener('pagehide', report); // Safari can leave a page without hiding it first
    const counter = setInterval(countSecond, 1000);
    const firstReport = setTimeout(report, FIRST_REPORT_MS);
    return () => {
      moves.forEach((name) => window.removeEventListener(name, noteMove));
      document.removeEventListener('click', noteClick, true);
      document.removeEventListener('visibilitychange', reportWhenHidden);
      window.removeEventListener('pagehide', report);
      clearInterval(counter);
      clearTimeout(firstReport);
    };
  }, []);
}

// What is in the middle of the screen
function getSection(pathname) {
  const middle = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
  const marked = middle?.closest('[data-section]');
  if (marked) return marked.dataset.section;
  const [, page, id] = pathname.split('/');
  return page === 'teams' && id ? 'teamPage' : PAGE_SECTIONS.get(page);
}

// The link's own ?utm_source= and the site the visitor comes from: only its name, never the page
function getOrigin() {
  return {
    utmSource: new URLSearchParams(window.location.search).get('utm_source'),
    referrer: document.referrer ? new URL(document.referrer).hostname : null,
  };
}
