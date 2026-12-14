import './EmptyState.css';

// "Nothing here yet": a dashed box (like a free table in the hall) with a title, a line of text and an action.
// Other props (role, …) go to the box.
export default function EmptyState({ title, children, action, className = '', ...props }) {
  return (
    <div className={`ui-state ${className}`} {...props}>
      <p className="ui-state__title">{title}</p>
      {children && <p className="ui-state__text">{children}</p>}
      {action && <div className="ui-state__action">{action}</div>}
    </div>
  );
}
