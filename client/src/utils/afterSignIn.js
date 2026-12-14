// Where to go once someone signs in, for a page that needs a signed-in visitor (an invite link, /join/:token).
// The backend's sign-in always ends on /sign-in/confirm (email) or / (Google), so the page is remembered here.
// localStorage, because the email link often opens in a new tab. Only for an hour: an old one would otherwise
// send someone into a team the next time they sign in.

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
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    localStorage.removeItem(STORAGE_KEY);
    return saved && Date.now() - saved.savedAt < MAX_AGE_MS ? saved.path : null;
  } catch {
    return null;
  }
}
