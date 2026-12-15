// Spreadsheets also run formulas after leading whitespace, and a leading tab or line break can start one.
// Some read the full-width signs the same way.
const FORMULA_START = /^(\s*[=+\-@＝＋－＠]|[\t\r\n])/;

export function toCsv(header: string[], rows: (string | number | null)[][]) {
  const lines = [header, ...rows].map((row) => row.map(csvCell).join(','));
  // The BOM makes Excel read the file as UTF-8, so Cyrillic shows correctly.
  return '﻿' + lines.join('\r\n') + '\r\n';
}

function csvCell(value: string | number | null) {
  if (value === null) return '';
  // A leading quote stops spreadsheets from running user text as a formula.
  const text = FORMULA_START.test(String(value)) ? `'${value}` : String(value);
  // Quote `;` too: bg-BG/European Excel uses `;` as delimiter, so unquoted `;=...` can start a formula cell.
  return /[",;\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
