import './EmptyState.css';

// A dashed box, like a free table in the hall. titleAs="h1" when the box is all there is on the page.
export default function EmptyState({ title, titleAs: Title = 'p', children, action, className = '', ...props }) {
  return (
    <div {...props} className={`ui-state ${className}`}>
      <Title className="ui-state__title">{title}</Title>
      {children && <p className="ui-state__text">{children}</p>}
      {action && <div className="ui-state__action">{action}</div>}
    </div>
  );
}
