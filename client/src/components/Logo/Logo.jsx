import { useId } from 'react';
import { LOGOS } from './logoData.js';

/**
 * The HackSofia Dissolve logo as inline SVG, so it takes the text colour (fill: currentColor)
 * and follows every colour theme.
 *   variant: 'line' (one line, fine dots), 'lineSmall' (one line for the nav: bigger dots),
 *            'stack' (HACK / SOFIA, hero), 'mark' (single dotted S)
 * Decorative by default; pass `label` when the logo is the only thing naming the link or heading.
 */
export default function Logo({ variant = 'line', className, label }) {
  const logo = LOGOS[variant];
  const maskId = `logo-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [x, y, w, h] = logo.viewBox.split(' ');

  return (
    <svg
      className={className}
      viewBox={logo.viewBox}
      data-logo={variant}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      <defs>
        {/* trusted, generated markup: the dot pattern that dissolves the letters */}
        <mask id={maskId} maskUnits="userSpaceOnUse" x={x} y={y} width={w} height={h} dangerouslySetInnerHTML={{ __html: logo.mask }} />
      </defs>
      <path d={logo.d} fill="currentColor" mask={`url(#${maskId})`} />
    </svg>
  );
}
