import './Card.css';

// A panel a step off the page: profile blocks, forms, admin boxes. Brings its own background and text colour,
// so it reads the same on light areas. shadow: the white edge + accent offset shadow of the sign-up sheet and
// team page. dots: the halftone texture. as: the element (div, section, article, li, …). Other props go to it.
export default function Card({ as: Tag = 'div', shadow = false, dots = false, className = '', children, ...props }) {
  const classes = ['ui-card', shadow && 'ui-card--shadow', dots && 'ui-card--dots', className].filter(Boolean).join(' ');
  return (
    <Tag className={classes} {...props}>
      {children}
    </Tag>
  );
}
