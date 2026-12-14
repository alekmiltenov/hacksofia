import { useRef, useState } from 'react';
import Doodle from '../../components/Doodle.jsx';
import { DOODLE_COLUMNS, DOODLE_ROWS } from '../../utils/doodle.js';
import { FIGURE_PATH } from '../../utils/figure.js';

// The dot grid over the figure's outline. Mouse, pen and finger draw through pointer events (touch-action: none in
// the CSS keeps the page from scrolling under a finger). Each stroke sets the cells it crosses to `value`
// (0 erases) within `brush` cells of the line, and reaches `onDraw` once, when it ends, as one undo step.
export default function DrawingBoard({ cells, value, brush, onDraw, ...props }) {
  const strokeRef = useRef(null); // { pointerId, cells, last } while a stroke is drawn; pointer events can outpace renders
  const [stroke, setStroke] = useState(null); // a copy of strokeRef's cells, to show them

  function cellAt(event) {
    const box = event.currentTarget.getBoundingClientRect();
    const column = Math.floor(((event.clientX - box.left) / box.width) * DOODLE_COLUMNS);
    const row = Math.floor(((event.clientY - box.top) / box.height) * DOODLE_ROWS);
    return [clamp(column, DOODLE_COLUMNS), clamp(row, DOODLE_ROWS)];
  }

  // Paints the line from the last cell to this one, so a fast stroke leaves no gaps
  function drawTo(event) {
    const current = strokeRef.current;
    const to = cellAt(event);
    const from = current.last ?? to;
    const steps = Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1]), 1);
    for (let step = 0; step <= steps; step += 1) {
      const column = Math.round(from[0] + ((to[0] - from[0]) * step) / steps);
      const row = Math.round(from[1] + ((to[1] - from[1]) * step) / steps);
      paintAround(current.cells, column, row, brush, value);
    }
    current.last = to;
    setStroke(current.cells.slice());
  }

  // One pointer draws at a time: a second finger (or a resting thumb) is ignored until the stroke ends
  function start(event) {
    if (event.button !== 0 || strokeRef.current) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true }); // so the keyboard shortcuts work right after drawing
    event.currentTarget.setPointerCapture?.(event.pointerId);
    strokeRef.current = { pointerId: event.pointerId, cells: cells.slice(), last: null };
    drawTo(event);
  }

  function move(event) {
    if (strokeRef.current?.pointerId === event.pointerId) drawTo(event);
  }

  function end(event) {
    if (strokeRef.current?.pointerId !== event.pointerId) return;
    const drawn = strokeRef.current.cells;
    strokeRef.current = null;
    setStroke(null);
    // A tap that changed nothing isn't a change (it would mark the plain figure as unsaved)
    if (drawn.some((cell, i) => cell !== cells[i])) onDraw(drawn);
  }

  return (
    <div {...props} className="drawing-board" onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
      <svg className="drawing-board__outline" viewBox="0 0 100 160" aria-hidden="true" focusable="false">
        <path d={FIGURE_PATH} vectorEffect="non-scaling-stroke" />
      </svg>
      <Doodle cells={stroke ?? cells} className="drawing-board__dots" />
    </div>
  );
}

// Brush 1 is one cell, 2 a 3 × 3 disc, 3 a 5 × 5 disc
function paintAround(cells, column, row, brush, value) {
  const radius = brush - 1;
  for (let dy = -radius; dy <= radius; dy += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      const x = column + dx;
      const y = row + dy;
      const isInside = dx * dx + dy * dy <= radius * radius + radius;
      if (isInside && x >= 0 && x < DOODLE_COLUMNS && y >= 0 && y < DOODLE_ROWS) cells[y * DOODLE_COLUMNS + x] = value;
    }
  }
}

function clamp(index, count) {
  return Math.min(Math.max(index, 0), count - 1);
}
