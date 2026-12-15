import { expect, it } from 'vitest';
import { toFieldErrors, toProfileBody, validateProfile } from './profile.js';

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
  expect(validateProfile({ ...VALID, phone: '0888 12' })).toEqual({ phone: 'invalid' });
  expect(validateProfile({ ...VALID, phone: ' - ' })).toEqual({ phone: 'required' });
});

it('removes spaces, dashes, dots and brackets from a phone before checking and sending it', () => {
  const typed = { ...VALID, phone: ' +359 (88) 812-34.56 ' };

  expect(validateProfile(typed)).toEqual({});
  expect(toProfileBody(typed).phone).toBe('+359888123456');
  expect(toProfileBody({ ...VALID, phone: '+359 (0)88 812 3456' }).phone).toBe('+359888123456');
  expect(toProfileBody({ ...VALID, phone: '00359 (0)88 812 3456' }).phone).toBe('00359888123456');
  expect(validateProfile({ ...VALID, phone: '+359 88 abc 3456' })).toEqual({ phone: 'invalid' });
});

it('maps nested backend fields to the form field they belong to', () => {
  expect(toFieldErrors({ fields: { 'skills.1': 'invalid', name: 'too_short' } })).toEqual({ skills: 'invalid', name: 'too_short' });
  expect(toFieldErrors({ code: 'internal_error' })).toEqual({});
});
