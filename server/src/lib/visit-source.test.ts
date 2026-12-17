import { expect, it } from 'vitest';
import { getSource, getSourceGroup } from './visit-source.js';

it.each([
  [null, 'www.google.com', 'Google', 'search'],
  [null, 'com.google.android.googlequicksearchbox', 'Google', 'search'],
  ['chatgpt.com', null, 'ChatGPT', 'ai'],
  [null, 'gemini.google.com', 'Gemini', 'ai'],
  [null, 'l.instagram.com', 'Instagram', 'social'],
  ['ig', 'l.instagram.com', 'Instagram', 'social'],
  ['poster', 'www.google.com', 'poster', 'other'],
  [null, 'www.school.bg', 'school.bg', 'other'],
  [null, 'mail.google.com', 'mail.google.com', 'other'],
  [null, 'hacksofia.example', 'direct', 'direct'],
  [null, null, 'direct', 'direct'],
])('utm_source %s and referrer %s are %s', (utm, referrer, source, group) => {
  expect(getSource(utm, referrer)).toBe(source);
  expect(getSourceGroup(source)).toBe(group);
});
