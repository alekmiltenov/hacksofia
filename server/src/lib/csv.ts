// Excel with `;` as separator (bg-BG) ignores our quotes, so a new cell also starts after a `;` or a line break
// inside the text. Spreadsheets skip spaces and quotes before a formula, and some read the full-width signs the same way.
// `[^\S\r\n]` is a space but not a line break, so no `'` lands between \r and \n.
const FORMULA_START = /(?<=^|[;\r\n])(?=(?:"|[^\S\r\n])*[=+\-@＝＋－＠])/g;
// A leading tab or line break can start a formula too. Excel drops the first 0 of a phone number.
const NEEDS_QUOTE = /^(?=[\t\r\n]|0\d+$)/;

export function toCsv(header: string[], rows: (string | number | null)[][]) {
  const lines = [header, ...rows].map((row) => row.map(csvCell).join(','));
  // The BOM makes Excel read the file as UTF-8, so Cyrillic shows correctly.
  return '﻿' + lines.join('\r\n') + '\r\n';
}

function csvCell(value: string | number | null) {
  if (value === null) return '';
  // A `'` makes spreadsheets read what follows as text.
  const text = String(value)
    .replace(FORMULA_START, "'")
    .replace(NEEDS_QUOTE, "'");
  return /[",;\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
