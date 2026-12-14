import './Card.css';

// Brings its own background and text colour, so it reads the same on light areas.
export default function Card({ as: Tag = 'div', shadow = false, dots = false, className = '', children, ...props }) {
  const classes = ['ui-card', shadow && 'ui-card--shadow', dots && 'ui-card--dots', className].filter(Boolean).join(' ');
  return (
    <Tag {...props} className={classes}>
      {children}
    </Tag>
  );
}
