import './Badge.css';

// A short label in mono caps: "FULL", "PENDING", "3 OPEN". stamp tilts it like the stamps on the team cards.
// tone: accent | light | outline | success | warning | danger.
export default function Badge({ tone = 'accent', stamp = false, className = '', children }) {
  const classes = ['ui-badge', `ui-badge--${tone}`, stamp && 'ui-badge--stamp', className].filter(Boolean).join(' ');
  return <span className={classes}>{children}</span>;
}
