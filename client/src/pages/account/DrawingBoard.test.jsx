import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { DOODLE_CELLS } from '../../utils/doodle.js';
import DrawingBoard from './DrawingBoard.jsx';

// The board is 100 × 160 px here, so a cell is 2.5 px
function renderBoard(cells, onDraw) {
  render(<DrawingBoard cells={cells} value={2} brush={1} onDraw={onDraw} data-testid="board" />);
  return screen.getByTestId('board');
}

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 100, height: 160 });
});

it('draws with the first finger only', () => {
  const onDraw = vi.fn();
  const board = renderBoard(new Uint8Array(DOODLE_CELLS), onDraw);
  fireEvent.pointerDown(board, { button: 0, pointerId: 1, clientX: 1, clientY: 1 });
  fireEvent.pointerDown(board, { button: 0, pointerId: 2, clientX: 51, clientY: 81 }); // a resting thumb
  fireEvent.pointerMove(board, { pointerId: 2, clientX: 61, clientY: 101 });
  fireEvent.pointerMove(board, { pointerId: 1, clientX: 11, clientY: 1 });
  fireEvent.pointerUp(board, { pointerId: 2 });
  expect(onDraw).not.toHaveBeenCalled();
  fireEvent.pointerUp(board, { pointerId: 1 });

  expect(onDraw).toHaveBeenCalledTimes(1);
  const drawn = onDraw.mock.calls[0][0];
  expect(drawn.filter(Boolean)).toHaveLength(5);
  expect([...drawn.subarray(0, 5)]).toEqual([2, 2, 2, 2, 2]);
});

it('ignores a tap that changes no dot', () => {
  const onDraw = vi.fn();
  const cells = new Uint8Array(DOODLE_CELLS);
  cells[0] = 2;
  const board = renderBoard(cells, onDraw);
  fireEvent.pointerDown(board, { button: 0, pointerId: 1, clientX: 1, clientY: 1 });
  fireEvent.pointerUp(board, { pointerId: 1 });
  expect(onDraw).not.toHaveBeenCalled();
});
