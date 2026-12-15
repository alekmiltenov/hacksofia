import { useEffect, useRef } from 'react';

// For a list whose row goes away after its button is pressed (cancel, decline, delete): the focused button goes with it
// and focus falls to the page's start. Call `markRemoving(button)` when the action starts. Once the row is gone, focus
// moves to the first button of the row now in its place (or its select, when that comes first: a row whose button
// stays disabled until a choice is made), or the last row, or to `rootRef`'s element (give it tabIndex={-1}) when no
// rows are left. If the row stays (the action failed) or focus is somewhere else, nothing moves.
export function useFocusAfterRemoval(rootRef, rowSelector) {
  const removing = useRef(null); // { row, index }

  useEffect(() => {
    const current = removing.current;
    if (!current || current.row.isConnected) return;
    removing.current = null;
    const root = rootRef.current;
    if (!root || document.activeElement !== document.body) return;
    const rows = root.querySelectorAll(rowSelector);
    const button = rows[Math.min(current.index, rows.length - 1)]?.querySelector('button:not(:disabled), select');
    (button ?? root).focus();
  });

  return (button) => {
    const row = button.closest(rowSelector);
    removing.current = { row, index: [...rootRef.current.querySelectorAll(rowSelector)].indexOf(row) };
  };
}
