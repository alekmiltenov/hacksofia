import './Divider.css';

// A horizontal rule between groups of content. dashed: the perforation line of the team cards.
export default function Divider({ dashed = false, className = '' }) {
  return <hr className={`ui-divider${dashed ? ' ui-divider--dashed' : ''} ${className}`} />;
}
