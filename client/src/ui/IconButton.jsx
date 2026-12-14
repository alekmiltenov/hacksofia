import Button from './Button.jsx';

// `label` is required: screen readers say it and it's the hover tooltip.
export default function IconButton({ label, variant = 'ghost', className = '', children, ...props }) {
  return (
    <Button variant={variant} className={`ui-button--icon ${className}`} aria-label={label} title={label} {...props}>
      {children}
    </Button>
  );
}
