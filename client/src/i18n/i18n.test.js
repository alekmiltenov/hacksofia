import { expect, it } from 'vitest';
import { fallbackLang, gradeName, localized } from './format.js';
import i18n from './i18n.js';

it('starts in English for a visitor who hasn’t picked a language', () => {
  expect(i18n.language).toBe('en');
});

it.each([
  ['bg', { bioBg: 'Опит', bioEn: 'Experience' }, 'Опит', undefined],
  ['bg', { bioBg: null, bioEn: 'Experience' }, 'Experience', 'en'],
  ['en', { bioBg: 'Опит', bioEn: 'Experience' }, 'Experience', undefined],
  ['en', { bioBg: 'Опит', bioEn: null }, 'Опит', 'bg'],
])('in %s, localized() reads %j as %s: the other language when one is empty, which fallbackLang() names', async (language, person, expected, lang) => {
  await i18n.changeLanguage(language);
  expect(localized(person, 'bio')).toBe(expected);
  expect(fallbackLang(person, 'bio')).toBe(lang);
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
