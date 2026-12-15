import { expect, it } from 'vitest';
import { keepTyped } from './keepTyped.js';

it('takes the saved value of a field nobody touched and keeps what was typed since', () => {
  const sent = { name: ' Ana ', school: 'Sofia High' };
  const saved = { name: 'Ana', school: 'Sofia High' };
  expect(keepTyped({ name: ' Ana ', school: 'Sofia High School' }, sent, saved)).toEqual({ name: 'Ana', school: 'Sofia High School' });
});
