// Tiny fetch wrapper. Every backend call goes through `request`.

export const API_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');

// `code` is the backend's stable error code (`team_full`, `not_found`, …; see server/API.md); show it with errorMessage() from
// i18n/format.js. `fields` comes with `validation_failed`: { name: 'too_short' }. `retryAfter` comes with
// `too_many_requests`: the seconds to wait, from the Retry-After header.
export class ApiError extends Error {
  constructor(status, code, message, fields, retryAfter) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
    this.retryAfter = retryAfter;
  }
}

// The account the pages show, { id, onChanged }, or null when signed out. components/ShownAccount.jsx keeps it up to date.
let shownAccount = null;

export function setShownAccount(account) {
  shownAccount = account;
}

export async function request(path, { method = 'GET', body } = {}) {
  // Every change names the account it was made for: the server refuses it once another tab has signed in as someone else
  const account = method === 'GET' ? null : shownAccount;
  const response = await fetch(API_URL + path, {
    method,
    headers: {
      ...(body && { 'Content-Type': 'application/json' }),
      ...(account && { 'X-Account-Id': account.id }),
    },
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'include', // sends the session cookie
  });

  if (!response.ok) {
    const { error, message, fields } = await readErrorBody(response);
    if (error === 'account_changed') await account.onChanged();
    const retryAfter = Number(response.headers.get('Retry-After')) || undefined;
    throw new ApiError(response.status, error ?? 'unknown_error', message ?? response.statusText, fields, retryAfter);
  }
  return response.status === 204 ? null : response.json();
}

// The backend answers errors with { "error": "team_full", "message": "..." }. Anything else (a proxy page, no body) gives {}.
async function readErrorBody(response) {
  try {
    return (await response.json()) ?? {};
  } catch {
    return {};
  }
}
