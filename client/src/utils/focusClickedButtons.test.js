import { fireEvent } from '@testing-library/react';
import { expect, it } from 'vitest';
import './focusClickedButtons.js';

it('focuses a clicked button, which Safari leaves out, but not one that Enter in a text field clicks', () => {
  document.body.innerHTML = '<input><button><b>Save</b></button>';
  const input = document.querySelector('input');
  const button = document.querySelector('button');
  input.focus();

  fireEvent.click(button, { detail: 0 });
  expect(input).toHaveFocus();

  fireEvent.click(button.firstChild, { detail: 1 });
  expect(button).toHaveFocus();
});
