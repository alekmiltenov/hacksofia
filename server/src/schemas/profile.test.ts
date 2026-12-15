import { expect, it } from 'vitest';
import { isProfileComplete, TERMS_VERSION } from './profile.js';

const profile = {
  name: 'Participant Name',
  school: 'School Name',
  grade: '10',
  skills: ['backend'],
  tshirtSize: 'M',
  termsVersion: TERMS_VERSION,
  phone: '+359888888888',
};

it('recognizes a complete saved profile', () => {
  expect(isProfileComplete(profile)).toBe(true);
});

it.each([
  ['name', { name: '' }],
  ['school', { school: null }],
  ['grade', { grade: '7' }],
  ['skills', { skills: [] }],
  ['tshirtSize', { tshirtSize: 'XXXL' }],
  ['phone', { phone: null }],
  ['termsVersion', { termsVersion: null }],
  ['termsVersion', { termsVersion: '2026-01-01' }],
] satisfies [string, Partial<Parameters<typeof isProfileComplete>[0]>][])(
  'rejects a saved profile with missing or invalid %s',
  (_field, invalid) => {
    expect(isProfileComplete({ ...profile, ...invalid })).toBe(false);
  },
);
