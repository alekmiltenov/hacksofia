import { useEffect, useRef } from 'react';

// Endless horizontal scroller. Children are rendered twice so the loop is seamless.
// Pauses while hovered. While a link inside has focus it stands still at the start and the link is scrolled fully into view.
// The second copy is inert, so the keyboard meets each link once.
// `reverse` scrolls the other way, `seconds` sets the speed.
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

  // Only longhands here: an inline `animation` shorthand would reset play-state and the stylesheet could never pause it.
  const style = {
    display: 'flex',
    width: 'max-content',
    animationDuration: `${seconds}s`,
    animationDirection: reverse ? 'reverse' : 'normal',
  };
  return (
    <div
      ref={ref}
      className={`marquee ${className}`}
      onFocus={(event) => event.target.scrollIntoView({ block: 'nearest', inline: 'nearest' })}
      onBlur={() => { ref.current.scrollLeft = 0; }}
    >
      <div style={style}>
        {children}
        <div aria-hidden="true" inert style={{ display: 'contents' }}>{children}</div>
      </div>
    </div>
  );
}
