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

const READ_TIMEOUT_MS = 20_000;
// A change can still go through after the page gives up on it, and trying again then fails or makes it twice. So it waits longer
// than the server's own limits together: 30 s for a database connection, 5 s each for Turnstile and the email.
const CHANGE_TIMEOUT_MS = 45_000;

// hasTimeout: false is for a call that can take minutes by design (the repo snapshot asks GitHub once per team).
export async function request(path, { method = 'GET', body, hasTimeout = true } = {}) {
  const timeoutMs = method === 'GET' ? READ_TIMEOUT_MS : CHANGE_TIMEOUT_MS;
  // Every change names the account it was made for: the server refuses it once another tab has signed in as someone else
  const account = method === 'GET' ? null : shownAccount;
  try {
    const response = await fetch(API_URL + path, {
      method,
      headers: {
        ...(body && { 'Content-Type': 'application/json' }),
        ...(account && { 'X-Account-Id': account.id }),
      },
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'include', // sends the session cookie
      // Safari before 16 has no AbortSignal.timeout: there a request just waits, as it did before
      signal: hasTimeout ? AbortSignal.timeout?.(timeoutMs) : undefined,
    });

    if (!response.ok) {
      const { error, message, fields } = await readErrorBody(response);
      // To a page, nobody being signed in any more is the same as someone else: the account it shows isn't open here
      const code = account && error === 'not_logged_in' ? 'account_changed' : (error ?? 'unknown_error');
      if (code === 'account_changed') await account.onChanged();
      const retryAfter = Number(response.headers.get('Retry-After')) || undefined;
      throw new ApiError(response.status, code, message ?? response.statusText, fields, retryAfter);
    }
    return response.status === 204 ? null : await response.json();
  } catch (error) {
    // To a page this is a lost connection, for which fetch throws a TypeError. A TimeoutError has a `code` of its own (23), which
    // a page would read as the backend's error code.
    if (error.name === 'TimeoutError') throw new TypeError('The request timed out');
    throw error;
  }
}

// The backend answers errors with { "error": "team_full", "message": "..." }. Anything else (a proxy page, no body) gives {}.
async function readErrorBody(response) {
  try {
    return (await response.json()) ?? {};
  } catch {
    return {};
  }
}
