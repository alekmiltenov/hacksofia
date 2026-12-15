import { memo } from 'react';
import { DOODLE_COLUMNS, DOODLE_ROWS, dotPath } from '../utils/doodle.js';
import { HEAD_BOX } from '../utils/figure.js';
import './Doodle.css';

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
  let path = '';
  for (let column = 0; column < dots.length; column += 1) path += dotPath(column, row, dots[column]);
  return path ? <path d={path} /> : null;
});
