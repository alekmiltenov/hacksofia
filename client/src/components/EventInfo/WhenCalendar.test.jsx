import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import WhenCalendar from './WhenCalendar.jsx';

const content = vi.hoisted(() => ({ value: {} }));
vi.mock('../../hooks/useEventContent.jsx', () => ({ useEventContent: () => content.value }));

const markedDays = (container) => [...container.querySelectorAll('.cal__day--event')].map((day) => day.textContent);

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
