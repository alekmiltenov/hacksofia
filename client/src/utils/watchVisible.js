// Calls onChange(true) while `el` is on screen in a visible tab, and onChange(false) otherwise (also at the start,
// until the first report). Returns the cleanup.
export function watchVisible(el, onChange) {
  let isInView = false;
  const sync = () => onChange(isInView && !document.hidden);
  const observer = new IntersectionObserver(([entry]) => {
    isInView = entry.isIntersecting;
    sync();
  });
  observer.observe(el);
  sync();
  document.addEventListener('visibilitychange', sync);
  return () => {
    observer.disconnect();
    document.removeEventListener('visibilitychange', sync);
  };
}
