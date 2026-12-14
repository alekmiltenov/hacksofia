import { Link } from 'react-router-dom';
import Spinner from './Spinner.jsx';
import './Button.css';

// loading keeps a <button> focusable (so focus isn't lost) but ignores clicks and tells screen readers it's busy.
export default function Button({
  variant = 'accent',
  size = 'm',
  shadow = false,
  loading = false,
  disabled = false,
  to,
  href,
  className = '',
  children,
  onClick,
  ...props
}) {
  const classes = ['ui-button', `ui-button--${variant}`, `ui-button--${size}`, shadow && 'ui-button--shadow', className]
    .filter(Boolean)
    .join(' ');
  const content = (
    <>
      {loading && <Spinner label={null} size="s" />}
      {children}
    </>
  );

  const isInactive = disabled || loading;
  if (to && !isInactive) return <Link to={to} className={classes} onClick={onClick} {...props}>{content}</Link>;
  if (href && !isInactive) return <a href={href} className={classes} onClick={onClick} {...props}>{content}</a>;
  if (to || href) {
    // No href and no click handler: it can't be followed, clicked or focused
    return <a role="link" aria-disabled="true" aria-busy={loading || undefined} className={classes} {...props}>{content}</a>;
  }
  return (
    <button
      type="button"
      className={classes}
      disabled={disabled}
      aria-disabled={loading || undefined}
      aria-busy={loading || undefined}
      {...props}
      onClick={loading ? (e) => e.preventDefault() : onClick}
    >
      {content}
    </button>
  );
}
