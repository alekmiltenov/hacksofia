import { Link } from 'react-router-dom';
import Spinner from './Spinner.jsx';
import './Button.css';

// The button of the site. With `to` it renders a router <Link>, with `href` an <a>, otherwise a <button>.
// variant: accent | dark | light | outline | ghost | danger. size: s | m | l. shadow: the hard offset shadow.
// loading keeps the button focusable (so focus isn't lost) but ignores clicks and tells screen readers it's busy.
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

  if (to && !disabled) return <Link to={to} className={classes} {...props}>{content}</Link>;
  if (href && !disabled) return <a href={href} className={classes} {...props}>{content}</a>;
  if (to || href) {
    // A disabled link has no href, so it can't be followed or focused
    return <a role="link" aria-disabled="true" className={classes} {...props}>{content}</a>;
  }
  return (
    <button
      type="button"
      className={classes}
      disabled={disabled}
      aria-disabled={loading || undefined}
      aria-busy={loading || undefined}
      {...props}
      onClick={loading ? (e) => e.preventDefault() : props.onClick}
    >
      {content}
    </button>
  );
}
