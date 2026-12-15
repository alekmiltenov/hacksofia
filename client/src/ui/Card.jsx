import './Card.css';

// Brings its own background and text colour, so it reads the same on light areas.
export default function Card({ as: Tag = 'div', shadow = false, className = '', children, ...props }) {
  const classes = ['ui-card', shadow && 'ui-card--shadow', className].filter(Boolean).join(' ');
  return (
    <Tag {...props} className={classes}>
      {children}
    </Tag>
  );
}
