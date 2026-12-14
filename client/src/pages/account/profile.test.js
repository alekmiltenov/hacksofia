import { expect, it } from 'vitest';
import { toFieldErrors, validateProfile } from './profile.js';

const VALID = {
  name: 'Ana Petrova',
  school: 'SMG',
  grade: '11',
  skills: ['frontend'],
  github: '',
  bio: '',
  tshirtSize: 'M',
  allergies: '',
  phone: '+359888123456',
};

it('accepts a complete profile with the optional fields left empty', () => {
  expect(validateProfile(VALID)).toEqual({});
});

it('follows the backend rules for lengths, GitHub names and phones', () => {
  expect(validateProfile({ ...VALID, name: ' A ', bio: 'x'.repeat(301), github: 'ana--p', phone: '+0888123456' })).toEqual({
    name: 'too_short',
    bio: 'too_long',
    github: 'invalid',
    phone: 'invalid',
  });
  // emoji count once, as on the server
  expect(validateProfile({ ...VALID, bio: '🙂'.repeat(300) })).toEqual({});
  expect(validateProfile({ ...VALID, phone: '0888 123 456' })).toEqual({ phone: 'invalid' });
});

it('maps nested backend fields to the form field they belong to', () => {
  expect(toFieldErrors({ fields: { 'skills.1': 'invalid', name: 'too_short' } })).toEqual({ skills: 'invalid', name: 'too_short' });
  expect(toFieldErrors({ code: 'internal_error' })).toEqual({});
});
