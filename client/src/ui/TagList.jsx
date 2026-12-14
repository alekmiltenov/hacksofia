import './TagList.css';

// label names the list for screen readers ("Skills") when no visible heading says it.
export default function TagList({ items, label, className = '', ...props }) {
  return (
    <ul {...props} className={`ui-tags ${className}`} aria-label={label}>
      {items.map((item) => (
        <li key={item} className="ui-tags__item">{item}</li>
      ))}
    </ul>
  );
}
