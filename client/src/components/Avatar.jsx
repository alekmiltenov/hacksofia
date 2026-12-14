import { useTranslation } from 'react-i18next';
import { initials } from '../utils/seeded.js';
import './Avatar.css';

// Round halftone avatar with initials. `highlight` uses accent-coloured dots (e.g. for the team leader).
// `open` renders a dashed "+" placeholder for an empty team spot.
export default function Avatar({ name, size = 38, highlight = false, open = false }) {
  const { t } = useTranslation();
  const style = { width: size, height: size, fontSize: Math.round(size * 0.32) };
  if (open) return <span className="avatar avatar--open" style={style} aria-label={t('avatar.openSpot')}>+</span>;
  return (
    <span className={`avatar font-display${highlight ? ' avatar--highlight' : ''}`} style={style} title={name}>
      {initials(name)}
    </span>
  );
}
