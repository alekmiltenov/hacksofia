import { describe, expect, it } from 'vitest';
import { httpsUrl, id, text } from './fields.js';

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
