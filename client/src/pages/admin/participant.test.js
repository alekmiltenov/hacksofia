import { expect, it } from 'vitest';
import { isEmailChanged, toChanges, toParticipantForm, validateChanges } from './participant.js';

const COMPLETE = {
  id: 'u1',
  name: 'Ana Petrova',
  email: 'ana@example.test',
  school: 'SMG',
  grade: '11',
  skills: ['frontend'],
  github: null,
  bio: null,
  avatar: 'v1.drawing',
  tshirtSize: 'M',
  allergies: null,
  phone: '+359888123456',
  locale: 'bg',
};
// A fresh account: everything but the email is still empty
const NEW_ACCOUNT = { ...COMPLETE, name: null, school: null, grade: null, skills: [], avatar: null, tshirtSize: null, phone: null };

it('sends nothing when nothing changed', () => {
  expect(toChanges(toParticipantForm(COMPLETE))).toEqual({});
  expect(toChanges(toParticipantForm(NEW_ACCOUNT))).toEqual({});
});

it('sends only the changed fields, trimmed, with emptied optional ones as null', () => {
  const values = { ...toParticipantForm({ ...COMPLETE, bio: 'Hi' }), name: '  Ana P.  ', bio: '', skills: ['frontend', 'design'] };

  expect(toChanges(values)).toEqual({ name: 'Ana P.', bio: null, skills: ['frontend', 'design'] });
});

it('sends the email trimmed and lowercased, and only when it really changed', () => {
  const values = toParticipantForm(COMPLETE);

  expect(isEmailChanged({ ...values, email: ' ANA@example.test ' })).toBe(false);
  expect(toChanges({ ...values, email: ' ANA@example.test ' })).toEqual({});
  expect(toChanges({ ...values, email: ' Ana.New@Example.test' })).toEqual({ email: 'ana.new@example.test' });
});

it('treats a phone typed with spaces like the saved one, and sends it without them', () => {
  const values = toParticipantForm(COMPLETE);

  expect(toChanges({ ...values, phone: '+359 888 123 456' })).toEqual({});
  const changed = { ...values, phone: '+359 88 812 3457' };
  expect(toChanges(changed)).toEqual({ phone: '+359888123457' });
  expect(validateChanges(changed, toChanges(changed))).toEqual({});
});

it('removes the drawing and changes the language', () => {
  expect(toChanges({ ...toParticipantForm(COMPLETE), avatar: null, locale: 'en' })).toEqual({ avatar: null, locale: 'en' });
});

it('checks only the changed fields, so an incomplete profile can still get a new email', () => {
  const values = { ...toParticipantForm(NEW_ACCOUNT), email: 'new@example.test' };

  expect(validateChanges(values, toChanges(values))).toEqual({});
});

it('uses the profile form’s rules and checks the email', () => {
  const values = { ...toParticipantForm(COMPLETE), name: 'A', phone: '', github: 'not valid', email: 'nope' };

  expect(validateChanges(values, toChanges(values))).toEqual({ name: 'too_short', phone: 'required', github: 'invalid', email: 'invalid' });
  expect(validateChanges({ ...values, email: ' ' }, { email: '' })).toEqual({ email: 'required' });
});
