import './Badge.css';

// stamp tilts it like the stamps on the team cards.
export default function Badge({ tone = 'accent', stamp = false, className = '', children, ...props }) {
  const classes = ['ui-badge', `ui-badge--${tone}`, stamp && 'ui-badge--stamp', className].filter(Boolean).join(' ');
  return <span {...props} className={classes}>{children}</span>;
}
