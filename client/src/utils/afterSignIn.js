// Where to go once someone signs in or completes their profile, for a page that needs a signed-in visitor (an invite link, /join/:token).
// The backend's sign-in always ends on /sign-in/confirm (email) or / (Google), so the page is remembered here.
// localStorage, because the email link often opens in a new tab. It's forgotten on sign-out and when read, and
// ignored when read more than an hour later (an idle browser keeps it until then). The page it leads back to must
// still ask before doing anything: whoever signs in next in this browser may be someone else.
// The same page is remembered again while the new account fills in its profile (JoinPage, ProfileForm).

const STORAGE_KEY = 'hacksofia-after-sign-in';
const MAX_AGE_MS = 60 * 60 * 1000;

export function rememberAfterSignIn(path) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ path, savedAt: Date.now() }));
  } catch {
    /* storage blocked: they land on the usual page and open the link again */
  }
}

/** The remembered path, or null. Reading it forgets it, so it's used once. */
export function takeAfterSignIn() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    localStorage.removeItem(STORAGE_KEY);
    const { path, savedAt } = JSON.parse(saved) ?? {};
    return Date.now() - savedAt < MAX_AGE_MS ? path : null;
  } catch {
    return null;
  }
}

export function forgetAfterSignIn() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* storage blocked: nothing was stored */
  }
}
