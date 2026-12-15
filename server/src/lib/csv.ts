// Excel with `;` as separator (bg-BG) ignores our quotes, so a new cell also starts after a `;` or a line break
// inside the text. Spreadsheets skip spaces and quotes before a formula, and some read the full-width signs the same way.
const FORMULA_START = /(?<=^|[;\r\n])(?=(?:"|[^\S\r\n])*[=+\-@＝＋－＠])/g;
// A leading tab or line break can start a formula too. Excel drops the first 0 of a phone number.
const CHANGED_BY_EXCEL = /^(?=[\t\r\n]|0\d+$)/;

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
    .replace(CHANGED_BY_EXCEL, "'");
  return /[",;\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
