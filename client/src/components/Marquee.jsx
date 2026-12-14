import { useEffect, useRef } from 'react';

// Endless horizontal scroller. Children are rendered twice so the loop is seamless.
// Pauses while hovered. `reverse` scrolls the other way, `seconds` sets the speed.
export default function Marquee({ children, seconds = 36, reverse = false, className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    let inView = typeof IntersectionObserver !== 'function';
    const sync = () => { el.toggleAttribute('data-paused', !inView || document.hidden); };
    const observer = typeof IntersectionObserver === 'function' ? new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      sync();
    }) : null;
    observer?.observe(el);
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  const style = {
    display: 'flex',
    width: 'max-content',
    animation: `marquee ${seconds}s linear infinite${reverse ? ' reverse' : ''}`,
  };
  return (
    <div ref={ref} className={`marquee ${className}`} style={{ overflow: 'hidden' }}>
      <div style={style}>
        {children}
        <div aria-hidden="true" style={{ display: 'contents' }}>{children}</div>
      </div>
    </div>
  );
}
