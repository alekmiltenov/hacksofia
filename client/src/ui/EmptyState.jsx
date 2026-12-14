import './EmptyState.css';

// A dashed box, like a free table in the hall.
export default function EmptyState({ title, children, action, className = '', ...props }) {
  return (
    <div {...props} className={`ui-state ${className}`}>
      <p className="ui-state__title">{title}</p>
      {children && <p className="ui-state__text">{children}</p>}
      {action && <div className="ui-state__action">{action}</div>}
    </div>
  );
}
