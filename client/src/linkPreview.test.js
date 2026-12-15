import { readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const html = readFileSync('index.html', 'utf8');
const tag = (name) => html.match(new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)"`))?.[1];

describe('link preview tags', () => {
  it('has the tags previews need, with absolute addresses', () => {
    expect(tag('og:title')).toMatch(/HackSofia 2027/);
    expect(tag('og:description')).toBeTruthy();
    expect(tag('og:url')).toMatch(/^https:\/\//);
    expect(tag('og:image')).toMatch(/^https:\/\/.+\/og-image\.png$/);
    expect(tag('og:image:alt')).toBeTruthy();
    expect(tag('twitter:card')).toBe('summary_large_image');
  });

  it('points at a picture that is 1200 x 630 and under 300 KB', () => {
    const picture = readFileSync('public/og-image.png');
    expect([picture.readUInt32BE(16), picture.readUInt32BE(20)]).toEqual([1200, 630]);
    expect(statSync('public/og-image.png').size).toBeLessThan(300 * 1024);
    expect([tag('og:image:width'), tag('og:image:height')]).toEqual(['1200', '630']);
  });

  it('keeps search engines out of the private pages only', () => {
    const lines = readFileSync('public/robots.txt', 'utf8').split('\n');
    expect(lines).toContain('User-agent: *');
    expect(lines.filter((line) => line.startsWith('Disallow:'))).toEqual([
      'Disallow: /api/',
      'Disallow: /admin',
      'Disallow: /account',
      'Disallow: /join',
      'Disallow: /sign-in',
    ]);
  });
});
