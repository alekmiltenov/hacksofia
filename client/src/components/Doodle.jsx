import { memo } from 'react';
import { DOODLE_COLUMNS, DOODLE_ROWS } from '../utils/doodle.js';
import { HEAD_BOX } from '../utils/figure.js';
import './Doodle.css';

const CELL = 100 / DOODLE_COLUMNS;
const RADIUS = [0, 0.45, 0.8, 1.2]; // per dot size, in the 100 × 160 box (a cell is 2.5 wide)

// A person's avatar doodle (utils/doodle.js cells) as SVG dots in the text colour, so it follows the theme:
// set `color` on it or a parent. `head` shows only the head, for round avatars. Decorative: say who it is nearby.
// One path per row, and a row only redraws when its dots change, so drawing on it stays cheap.
export default function Doodle({ cells, head = false, className = '', ...props }) {
  const rows = [];
  for (let row = 0; row < DOODLE_ROWS; row += 1) {
    const start = row * DOODLE_COLUMNS;
    rows.push(<DoodleRow key={row} row={row} dots={cells.subarray(start, start + DOODLE_COLUMNS).join('')} />);
  }
  return (
    <svg viewBox={head ? HEAD_BOX : '0 0 100 160'} className={`doodle ${className}`} aria-hidden="true" focusable="false" {...props}>
      {rows}
    </svg>
  );
}

const DoodleRow = memo(function DoodleRow({ row, dots }) {
  const y = (row + 0.5) * CELL;
  let path = '';
  for (let column = 0; column < dots.length; column += 1) {
    const r = RADIUS[dots[column]];
    if (r) path += `M${((column + 0.5) * CELL - r).toFixed(2)} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
  }
  return path ? <path d={path} /> : null;
});
