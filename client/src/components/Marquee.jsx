import { useEffect, useRef } from 'react';
import { watchVisible } from '../utils/watchVisible.js';

// Endless horizontal scroller. Children are rendered twice so the loop is seamless.
// Pauses while hovered. While a link inside has keyboard focus it stands still at the start and the link is scrolled fully into view.
// The second copy is hidden from screen readers and its links are out of the tab order, so each link is met once.
// `reverse` scrolls the other way, `seconds` sets the speed.
export default function Marquee({ children, seconds = 36, reverse = false, className = '' }) {
  const ref = useRef(null);
  useEffect(() => watchVisible(ref.current, (isVisible) => ref.current.toggleAttribute('data-paused', !isVisible)), []);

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
      onMouseDown={(event) => event.preventDefault()} // a click must not focus its link: the strip would jump before the click lands
      onFocus={(event) => event.target.scrollIntoView({ block: 'nearest', inline: 'nearest' })}
      onAnimationStart={() => { ref.current.scrollLeft = 0; }}
    >
      <div style={style}>
        {children}
        <div aria-hidden="true" style={{ display: 'contents' }} ref={(copy) => copy?.querySelectorAll('a').forEach((link) => { link.tabIndex = -1; })}>{children}</div>
      </div>
    </div>
  );
}
