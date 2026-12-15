import { describe, expect, it } from 'vitest';
import { httpsUrl, id, multilineText, text } from './fields.js';

describe('id', () => {
  it('accepts ASCII letters, digits, hyphens, and underscores', () => {
    expect(id.parse('Team_1-abc')).toBe('Team_1-abc');
  });

  it.each(['', ' ', 'a/b', 'a.b', 'a\0b'])('rejects invalid id %j', (value) => {
    expect(id.safeParse(value).success).toBe(false);
  });
});

describe('text', () => {
  it('trims whitespace and counts length in code points', () => {
    expect(text(2, 4).parse('  🧩🧩  ')).toBe('🧩🧩');
    expect(text(1, 2).parse('🧩🧩')).toBe('🧩🧩');
    expect(text(0).parse('   ')).toBe('');
  });

  it('rejects text outside bounds, NUL, and lone surrogates', () => {
    expect(text(1, 5).safeParse('   ').success).toBe(false);
    expect(text(1, 2).safeParse('🧩🧩🧩').success).toBe(false);
    expect(text(1, 10).safeParse('a\0b').success).toBe(false);
    expect(text(1, 10).safeParse('a\ud800b').success).toBe(false);
  });
});

describe('one-line text', () => {
  it.each([
    'Ada\nLovelace',
    'Ada\tLovelace',
    'Ada\u2028Lovelace',
    'Ada\u2029Lovelace',
    'Ada\u0007',
    'Ada\u202Eevol',
    'Ada\u2066x\u2069',
    'Ada\u200E',
    'Ada\u200F',
    'Ada\u061C',
  ])('rejects %j', (value) => {
    expect(text(2, 40).safeParse(value).success).toBe(false);
  });

  it.each(['\u200B\u200B', '\u2060\u2060', '\u00AD\u00AD', '\u3164\u3164'])(
    'rejects %j, which cannot be seen',
    (value) => {
      expect(text(2, 40).safeParse(value).success).toBe(false);
    },
  );

  it.each([
    'Алек Милтенов',
    'José Ñandú',
    'محمد علي',
    '李小龍',
    'Ada Lovelace-King',
    '👨‍👩‍👧 family',
    '❤️ Team',
    'e\u0301 mark',
    'Zero\u200Bwidth',
  ])('accepts %j', (value) => {
    expect(text(2, 40).safeParse(value).success).toBe(true);
  });
});

describe('multilineText', () => {
  it('keeps line breaks and still refuses other hidden characters', () => {
    expect(multilineText(1).parse('One\r\nTwo\nThree')).toBe(
      'One\r\nTwo\nThree',
    );
    expect(multilineText(1).safeParse('One\u2028Two').success).toBe(false);
    expect(multilineText(1).safeParse('One\u202ETwo').success).toBe(false);
    expect(multilineText(1).safeParse('One\u0007').success).toBe(false);
    expect(multilineText(1).safeParse('\n\u200B\n').success).toBe(false);
  });
});

describe('httpsUrl', () => {
  it('trims surrounding whitespace and accepts valid https URLs up to 500 chars', () => {
    expect(httpsUrl.parse('  https://example.com/path?x=1  ')).toBe(
      'https://example.com/path?x=1',
    );
    const maxUrl = `https://example.com/${'a'.repeat(480)}`;
    expect(httpsUrl.parse(maxUrl)).toBe(maxUrl);
  });

  it.each([
    'http://example.com',
    'https:example.com',
    'https://',
    'https://example.com/a\nb',
    'https://example.com/a\rb',
    'https://example.com/a\tb',
    'https://example.com/a b',
    'https://example.com/a\x07b',
    'https://example.com/\0',
    'https://example.com/\ud800',
    `https://example.com/${'a'.repeat(481)}`,
  ])('rejects invalid URL %j', (value) => {
    expect(httpsUrl.safeParse(value).success).toBe(false);
  });
});
