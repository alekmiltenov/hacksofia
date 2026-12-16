import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import WhenCalendar from './WhenCalendar.jsx';

const content = vi.hoisted(() => ({ value: {} }));
vi.mock('../../hooks/useEventContent.jsx', () => ({ useEventContent: () => content.value }));

const markedDays = (container) => [...container.querySelectorAll('.cal__day--event')].map((day) => day.textContent);
const boxes = (container) => [...container.querySelectorAll('.cal__range')].map((box) => [box.style.gridRow, box.style.gridColumn, box.className]);

it('marks every event day of the month shown and names the dates for screen readers', () => {
  content.value = { calendar: { year: 2027, month: 1, firstDay: 29, lastDay: 31 }, datesText: '29 January – 1 February 2027' };
  const { container } = render(<WhenCalendar />);

  expect(markedDays(container)).toEqual(['29', '30', '31']);
  expect(screen.getByRole('group', { name: '29 January – 1 February 2027' })).toBeTruthy();
});

it('marks no day when only the month is known, and keeps the blank page without dates', () => {
  content.value = { calendar: { year: 2027, month: 2 } };
  const { container, rerender } = render(<WhenCalendar />);
  expect(markedDays(container)).toEqual([]);

  content.value = { calendar: null };
  rerender(<WhenCalendar />);
  expect(container.querySelector('.cal--undated')).toBeTruthy();
  expect(markedDays(container)).toEqual([]);
});

it.each([
  ['inside a week', 5, 7, [['1 / span 1', '5 / 8', 'cal__range cal__range--start cal__range--end']]],
  ['of one day', 5, 5, [['1 / span 1', '5 / 6', 'cal__range cal__range--start cal__range--end']]],
  ['into the next week', 12, 16, [['2 / span 1', '5 / 8', 'cal__range cal__range--start'], ['3 / span 1', '1 / 3', 'cal__range cal__range--end']]],
])('draws one box behind an event %s, rounded only at its real ends', (_, firstDay, lastDay, expected) => {
  content.value = { calendar: { year: 2027, month: 2, firstDay, lastDay } };
  const { container } = render(<WhenCalendar />);

  expect(boxes(container)).toEqual(expected);
});
