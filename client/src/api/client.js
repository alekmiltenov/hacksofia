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

const TIMEOUT_MS = 20_000;

// hasTimeout: false is for a call that can take minutes by design (the repo snapshot asks GitHub once per team).
export async function request(path, { method = 'GET', body, hasTimeout = true } = {}) {
  try {
    const response = await fetch(API_URL + path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'include', // sends the session cookie
      // Safari before 16 has no AbortSignal.timeout: there a request just waits, as it did before
      signal: hasTimeout ? AbortSignal.timeout?.(TIMEOUT_MS) : undefined,
    });

    if (!response.ok) {
      const { error, message, fields } = await readErrorBody(response);
      const retryAfter = Number(response.headers.get('Retry-After')) || undefined;
      throw new ApiError(response.status, error ?? 'unknown_error', message ?? response.statusText, fields, retryAfter);
    }
    return response.status === 204 ? null : await response.json();
  } catch (error) {
    // No answer in time is a lost connection: fetch throws a TypeError then, which pages show as "couldn't reach the server"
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
