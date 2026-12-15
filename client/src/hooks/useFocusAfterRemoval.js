import { useEffect, useRef } from 'react';

// For a list whose row goes away after its button is pressed (cancel, decline, delete): the focused button goes with it
// and focus falls to the page's start. Call `markRemoving(button)` when the action starts. Once the row is gone, focus
// moves to the row now in its place (or the last row): to its first enabled button or select, whichever comes first.
// With no rows left it moves to `rootRef`'s element (give it tabIndex={-1}). If the row stays (the action failed) or
// focus is somewhere else, nothing moves.
export function useFocusAfterRemoval(rootRef, rowSelector) {
  const removing = useRef(null); // { row, index }

  useEffect(() => {
    const current = removing.current;
    if (!current || current.row.isConnected) return;
    removing.current = null;
    const root = rootRef.current;
    if (!root || document.activeElement !== document.body) return;
    const rows = root.querySelectorAll(rowSelector);
    const control = rows[Math.min(current.index, rows.length - 1)]?.querySelector('button:not(:disabled), select');
    (control ?? root).focus();
  });

  return (button) => {
    const row = button.closest(rowSelector);
    removing.current = { row, index: [...rootRef.current.querySelectorAll(rowSelector)].indexOf(row) };
  };
}
