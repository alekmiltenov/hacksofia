// Endless horizontal scroller. Children are rendered twice so the loop is seamless.
// Pauses while hovered. `reverse` scrolls the other way, `seconds` sets the speed.
export default function Marquee({ children, seconds = 36, reverse = false, className = '' }) {
  const style = {
    display: 'flex',
    width: 'max-content',
    animation: `marquee ${seconds}s linear infinite${reverse ? ' reverse' : ''}`,
    willChange: 'transform',
  };
  return (
    <div className={`marquee ${className}`} style={{ overflow: 'hidden' }}>
      <div style={style}>
        {children}
        <div aria-hidden="true" style={{ display: 'contents' }}>{children}</div>
      </div>
    </div>
  );
}
