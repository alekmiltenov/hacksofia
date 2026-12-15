import { useEffect, useRef } from 'react';
import { errorMessage } from '../../i18n/format.js';
import { useToast } from '../../ui/Toast.jsx';

// Puts an item one step up (-1) or down (1) in AdminResource's list: sends the new order, reloads, and keeps focus on
// the arrow that was pressed. `items` is the full list and `reorder` is the section's own save of a new order.
export function useMoveItem(items, reorder, reload) {
  const showToast = useToast();
  const isMoving = useRef(false);
  const movedBy = useRef(null); // the move button to focus again once the list reloads

  useEffect(() => {
    const button = movedBy.current;
    movedBy.current = null;
    // At the top or bottom it's now disabled: the other arrow is beside it (up first, then down)
    if (button?.disabled) (button.previousElementSibling ?? button.nextElementSibling).focus();
    else button?.focus();
  }, [items]);

  return async function move(item, step, button) {
    if (isMoving.current) return;
    isMoving.current = true;
    const ordered = [...items];
    const from = ordered.indexOf(item);
    [ordered[from], ordered[from + step]] = [ordered[from + step], item];
    try {
      await reorder(ordered);
    } catch (caught) {
      showToast(errorMessage(caught.code), { tone: 'error' });
    }
    movedBy.current = button;
    await reload();
    isMoving.current = false;
  };
}
