import Button from './Button.jsx';

// A square button that shows only an icon. `label` is required: screen readers say it and it's the hover tooltip.
// Takes every Button prop; the variant defaults to ghost.
export default function IconButton({ label, variant = 'ghost', className = '', children, ...props }) {
  return (
    <Button variant={variant} className={`ui-button--icon ${className}`} aria-label={label} title={label} {...props}>
      {children}
    </Button>
  );
}
