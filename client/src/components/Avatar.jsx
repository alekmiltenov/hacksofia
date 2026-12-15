import { useTranslation } from 'react-i18next';
import { doodleMask } from '../utils/doodle.js';
import { HEAD_BOX } from '../utils/figure.js';
import { initials } from '../utils/seeded.js';
import './Avatar.css';

// Round halftone avatar with initials, or the head of the person's doodle (`avatar`, utils/doodle.js) when they drew one.
// `highlight` uses accent-coloured dots (e.g. for the team leader). `open` renders a dashed "+" placeholder for an empty team spot.
export default function Avatar({ name, avatar = null, size = 38, highlight = false, open = false }) {
  const { t } = useTranslation();
  const style = { width: size, height: size, fontSize: Math.round(size * 0.32) };
  if (open) return <span className="avatar avatar--open" style={style} aria-label={t('avatar.openSpot')}>+</span>;
  const mask = doodleMask(avatar, HEAD_BOX);
  return (
    <span className={`avatar font-display${highlight ? ' avatar--highlight' : ''}${mask ? ' avatar--doodle' : ''}`} style={style} title={name}>
      {mask ? (
        <>
          <span className="avatar__doodle" aria-hidden="true" style={{ WebkitMaskImage: mask, maskImage: mask }} />
          <span className="visually-hidden">{initials(name)}</span>
        </>
      ) : initials(name)}
    </span>
  );
}
