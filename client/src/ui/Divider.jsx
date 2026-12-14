import './Divider.css';

// dashed: the perforation line of the team cards.
export default function Divider({ dashed = false, className = '', ...props }) {
  return <hr {...props} className={`ui-divider${dashed ? ' ui-divider--dashed' : ''} ${className}`} />;
}
