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
    expect(text(0, 10).parse('   ')).toBe('');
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

  it.each(['\u0438\u0306', '\u0438\u200B\u0306'])(
    'saves a letter and its accent as one character (%j)',
    (letter) => {
      expect(text(3, 40).parse(`Зме${letter}`)).toBe('Зме\u0439');
    },
  );

  it('saves the text the way it shows', () => {
    expect(
      text(2, 40).parse('\uFEFFTe\u200Bam\u2060 \u00A0 \u00AD1\u2800'),
    ).toBe('Team 1');
  });

  it.each(['\u200B\u200B', '\u2060\u2060', '\u00AD\u00AD', '\u3164\u3164'])(
    'rejects %j, which cannot be seen',
    (value) => {
      expect(text(2, 40).safeParse(value).success).toBe(false);
    },
  );

  it.each([
    'Мария Петрова',
    'José Ñandú',
    'محمد علي',
    'علی\u200Cرضا',
    '李小龍',
    'Ada Lovelace-King',
    '👨‍👩‍👧 family',
    '❤️ Team',
    'Team 1\uFE0F\u20E3',
    'e\u0301 mark',
  ])('accepts %j', (value) => {
    expect(text(2, 40).safeParse(value).success).toBe(true);
  });
});

describe('multilineText', () => {
  it('keeps line breaks and tabs', () => {
    expect(multilineText(1, 100).parse('One\r\nTwo\n\tThree')).toBe(
      'One\r\nTwo\n\tThree',
    );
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
