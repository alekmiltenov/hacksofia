import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fallbackLang, formatDateRange, gradeName, localized } from './format.js';
import i18n from './i18n.js';

it.each(['index.html', 'src/i18n/en.json', 'src/i18n/bg.json'])('has no long dashes in %s', (file) => {
  expect(readFileSync(file, 'utf8')).not.toMatch(/[–—]/);
});

it.each(['en', 'bg'])('writes the days of an event with a plain dash in %s', async (language) => {
  await i18n.changeLanguage(language);
  expect(formatDateRange(new Date('2027-02-05T16:00Z'), new Date('2027-02-07T16:00Z'))).toMatch(/^5\s?-\s?7 /);
  await i18n.changeLanguage('en');
});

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

describe('the language at start', () => {
  afterEach(() => {
    localStorage.clear();
    window.history.pushState({}, '', '/');
  });

  async function startAt(address, saved) {
    if (saved) localStorage.setItem('hacksofia-language', saved);
    window.history.pushState({}, '', address);
    vi.resetModules();
    return (await import('./i18n.js')).default.language;
  }

  it('is Bulgarian on /bg, even for a visitor who chose English', async () => {
    expect(await startAt('/bg', 'en')).toBe('bg');
  });

  it('is the saved choice on /', async () => {
    expect(await startAt('/', 'bg')).toBe('bg');
  });

  it('is English on any other address for a visitor who never chose', async () => {
    expect(await startAt('/mentors', null)).toBe('en');
  });
});
