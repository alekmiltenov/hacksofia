import { expect, it } from 'vitest';
import { toCsv } from './csv.js';

it('writes a BOM, a header and CRLF rows', () => {
  expect(toCsv(['a', 'b'], [['x', 1]])).toBe('﻿a,b\r\nx,1\r\n');
});

it('quotes commas, quotes and line breaks', () => {
  const csv = toCsv(
    ['a'],
    [['x,y'], ['say "hi"'], ['one\ntwo'], ['one\r\ntwo']],
  );
  expect(csv).toBe(
    '﻿a\r\n"x,y"\r\n"say ""hi"""\r\n"one\ntwo"\r\n"one\r\ntwo"\r\n',
  );
});

it('prefixes formula starts with a quote and leaves other values alone', () => {
  const csv = toCsv(
    ['a'],
    [['=1+1'], ['+1'], ['-1'], ['@SUM(A1)'], ['a=b'], ['Иван'], [null]],
  );
  expect(csv).toBe(
    "﻿a\r\n'=1+1\r\n'+1\r\n'-1\r\n'@SUM(A1)\r\na=b\r\nИван\r\n\r\n",
  );
});

it('prefixes full-width formula starts', () => {
  const csv = toCsv(['a'], [['＝1+1'], ['＋1'], ['－1'], ['＠SUM(A1)']]);
  expect(csv).toBe("\uFEFFa\r\n'＝1+1\r\n'＋1\r\n'－1\r\n'＠SUM(A1)\r\n");
});

it('quotes a formula value that also needs quoting', () => {
  expect(toCsv(['a'], [['=a,b']])).toBe('﻿a\r\n"\'=a,b"\r\n');
});

it('prefixes formulas after leading whitespace and leading tabs or line breaks', () => {
  const csv = toCsv(['a'], [[' =1+1'], ['\t@x'], ['\tplain'], ['\nline']]);
  expect(csv).toBe("﻿a\r\n' =1+1\r\n'\t@x\r\n'\tplain\r\n\"'\nline\"\r\n");
});

it('keeps text after a semicolon or a line break from starting a formula', () => {
  const cells = [
    'a;b',
    'hi;=1+1',
    'hi; "=1+1',
    'hi\n=1+1',
    'hi\r\n+1',
    '=1+1;2',
  ];
  const csv = toCsv(
    ['a'],
    cells.map((cell) => [cell]),
  );
  expect(csv).toBe(
    [
      '﻿a',
      '"a;b"',
      '"hi;\'=1+1"',
      '"hi;\' ""=1+1"',
      '"hi\n\'=1+1"',
      '"hi\r\n\'+1"',
      '"\'=1+1;2"',
      '',
    ].join('\r\n'),
  );
});

it('keeps the first 0 of a phone number', () => {
  expect(toCsv(['a'], [['0888123456'], ['0 items']])).toBe(
    "﻿a\r\n'0888123456\r\n0 items\r\n",
  );
});
