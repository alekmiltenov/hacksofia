import type { Locale } from '../generated/prisma/client.js';
import { authOrigin } from '../lib/auth-origin.js';

type EmailParts = {
  locale: Locale;
  label: string;
  heading: string;
  text: string;
  button: string;
  url: string;
  copyHint?: string;
  note: string;
};

const DISPLAY = "'Arial Black', 'Helvetica Neue', Helvetica, Arial, sans-serif";
const BODY = "'Helvetica Neue', Helvetica, Arial, sans-serif";
const MONO = "Menlo, Consolas, 'Courier New', monospace";

export const ACCOUNT_NOTE = {
  en: 'You’re getting this email because you have a HackSofia account.',
  bg: 'Получаваш този имейл, защото имаш профил в HackSofia.',
};

export function renderEmail(parts: EmailParts) {
  return {
    text: `${parts.text}\n\n${parts.url}\n\n${parts.note}`,
    html: renderHtml(parts),
  };
}

// Tables and inline styles: Gmail drops most of <style>, Outlook most of modern CSS.
function renderHtml(parts: EmailParts) {
  const label = escapeHtml(parts.label);
  const heading = escapeHtml(parts.heading);
  const text = escapeHtml(parts.text);
  const button = escapeHtml(parts.button);
  const url = escapeHtml(parts.url);
  const note = escapeHtml(parts.note);
  const copyAddress = parts.copyHint
    ? `
  <p style="margin:28px 0 0;padding:20px 0 0;border-top:1px solid #d0d0d0;color:#5f5f5f;font:400 13px/1.55 ${BODY};">${escapeHtml(parts.copyHint)}<br>
    <a href="${url}" style="color:#0b0b0b;word-break:break-all;">${url}</a></p>`
    : '';

  return `<!doctype html>
<html lang="${parts.locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${heading}</title>
</head>
<body style="margin:0;padding:0;background:#f2f2f2;">
<div style="display:none;max-height:0;overflow:hidden;">${text}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2f2f2;">
<tr><td align="center" style="padding:32px 16px 48px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;text-align:left;">
<tr><td style="background:#ffffff;border:2px solid #0b0b0b;box-shadow:8px 8px 0 #0b0b0b;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td style="padding:20px 28px;background:#0b0b0b;">
  <a href="${authOrigin}" style="color:#f2f2f2;text-decoration:none;"><img src="${authOrigin}/email-logo.png" width="220" height="21" alt="HACKSOFIA" style="display:block;border:0;color:#f2f2f2;font:900 20px/21px ${DISPLAY};"></a>
</td></tr>
<tr><td style="padding:32px 28px;">
  <p style="margin:0 0 12px;color:#5f5f5f;font:700 12px/1.4 ${MONO};letter-spacing:2px;">${label}</p>
  <h1 style="margin:0 0 16px;color:#0b0b0b;font:900 28px/1.1 ${DISPLAY};">${heading}</h1>
  <p style="margin:0 0 24px;color:#2b2b2b;font:400 16px/1.55 ${BODY};overflow-wrap:anywhere;word-break:break-word;">${text}</p>
  <table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:#0b0b0b;">
    <a href="${url}" style="display:inline-block;padding:16px 28px;color:#f2f2f2;font:900 15px/1.2 ${DISPLAY};letter-spacing:1px;text-decoration:none;">${button}&nbsp;&rarr;</a>
  </td></tr></table>${copyAddress}
</td></tr>
</table>
</td></tr>
<tr><td style="padding:28px 0 0;color:#5f5f5f;font:400 13px/1.55 ${BODY};">${note}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`;
}

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
