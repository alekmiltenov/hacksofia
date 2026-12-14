import { describe, expect, it } from 'vitest';
import { fromSofiaInput, toSofiaInput } from './sofiaTime.js';

// In 2027 Sofia's clocks go from 03:00 to 04:00 on 28 March and from 04:00 back to 03:00 on 31 October.

describe('fromSofiaInput', () => {
  it.each([
    ['winter', '2027-02-05T18:00', '2027-02-05T18:00:00+02:00'],
    ['summer', '2027-07-05T18:00', '2027-07-05T18:00:00+03:00'],
    ['midnight', '2027-01-01T00:00', '2027-01-01T00:00:00+02:00'],
    ['the last minute before the spring change', '2027-03-28T02:59', '2027-03-28T02:59:00+02:00'],
    ['the first minute after it', '2027-03-28T04:00', '2027-03-28T04:00:00+03:00'],
    ['the hour autumn repeats (its first pass)', '2027-10-31T03:30', '2027-10-31T03:30:00+03:00'],
    ['after the autumn change', '2027-10-31T04:00', '2027-10-31T04:00:00+02:00'],
  ])('%s', (_, value, iso) => {
    expect(fromSofiaInput(value)).toBe(iso);
  });

  it('has nothing for the hour spring skips, or for half a date', () => {
    expect(fromSofiaInput('2027-03-28T03:30')).toBeNull();
    expect(fromSofiaInput('2027-03')).toBeNull();
  });
});

describe('toSofiaInput', () => {
  it('shows an API date as Sofia wall-clock time on both sides of a change', () => {
    expect(toSofiaInput('2027-03-28T00:59:00.000Z')).toBe('2027-03-28T02:59');
    expect(toSofiaInput('2027-03-28T01:00:00.000Z')).toBe('2027-03-28T04:00');
    expect(toSofiaInput('2027-10-31T00:30:00.000Z')).toBe('2027-10-31T03:30');
    expect(toSofiaInput('2027-10-31T01:30:00.000Z')).toBe('2027-10-31T03:30');
    expect(toSofiaInput('2027-12-31T22:00:00.000Z')).toBe('2028-01-01T00:00');
  });

  it('is empty for no date', () => {
    expect(toSofiaInput(null)).toBe('');
  });
});
