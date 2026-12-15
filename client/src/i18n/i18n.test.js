import { expect, it } from 'vitest';
import { gradeName, localized } from './format.js';
import i18n from './i18n.js';

it('starts in English for a visitor who hasn’t picked a language', () => {
  expect(i18n.language).toBe('en');
});

it.each([
  ['bg', { bioBg: 'Опит', bioEn: 'Experience' }, 'Опит'],
  ['bg', { bioBg: null, bioEn: 'Experience' }, 'Experience'],
  ['en', { bioBg: 'Опит', bioEn: 'Experience' }, 'Experience'],
  ['en', { bioBg: 'Опит', bioEn: null }, 'Опит'],
])('in %s, localized() reads %j as %s: the other language when one is empty', async (language, person, expected) => {
  await i18n.changeLanguage(language);
  expect(localized(person, 'bio')).toBe(expected);
  await i18n.changeLanguage('en');
});

it.each([
  ['bg', '8', '8. клас'],
  ['bg', 'uni2', 'Университет, 2. курс'],
  ['en', '12', 'Grade 12'],
  ['en', 'uni1', 'University, year 1'],
  ['en', null, ''],
])('in %s, gradeName() writes %s as "%s"', async (language, grade, expected) => {
  await i18n.changeLanguage(language);
  expect(gradeName(grade)).toBe(expected);
  await i18n.changeLanguage('en');
});
