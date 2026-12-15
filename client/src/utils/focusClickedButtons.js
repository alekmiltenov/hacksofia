// Safari doesn't focus a button that is clicked. Other browsers do, and our menus and dialogs count on it: Esc reaches an
// open menu only from inside it, and a closed dialog gives the focus back to the button that opened it.
document.addEventListener('click', (event) => {
  // Enter in a text field clicks the form's button too, with detail 0: there the focus stays in the field
  if (event.detail > 0) event.target.closest('button')?.focus({ preventScroll: true });
}, true); // the capture phase: before React's own click handlers
