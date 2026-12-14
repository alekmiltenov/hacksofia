import './TagList.css';

// A row of tags: a team's stack, someone's skills. items: array of strings. label: what the list is, for
// screen readers ("Skills"), when no visible heading says it.
export default function TagList({ items, label, className = '' }) {
  return (
    <ul className={`ui-tags ${className}`} aria-label={label}>
      {items.map((item) => (
        <li key={item} className="ui-tags__item">{item}</li>
      ))}
    </ul>
  );
}
