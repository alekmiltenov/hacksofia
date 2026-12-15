const STORAGE_KEY = 'hacksofia-reloaded-at';
const MIN_GAP_MS = 60 * 1000;

// A deploy deletes the old build's files, so a tab from before it can't load the parts it doesn't have yet (the
// map, the admin area). A reload gets the new build. If a file stays missing, the page must not reload forever.
export function reloadForNewBuild() {
  const reloadedAt = Number(sessionStorage.getItem(STORAGE_KEY));
  if (Date.now() - reloadedAt < MIN_GAP_MS) return;
  sessionStorage.setItem(STORAGE_KEY, Date.now());
  window.location.reload();
}
