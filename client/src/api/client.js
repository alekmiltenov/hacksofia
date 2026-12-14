// Tiny fetch wrapper. Every backend call goes through `request`.
// The backend address comes from VITE_API_URL (see .env.example).

const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

// No backend configured → the app runs on the example data in mockApi.js.
export const USE_MOCK_DATA = API_URL === '';

// `code` is the backend's stable error code (`team_full`, `not_found`, …; see server/API.md), for showing friendly text per code.
export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function request(path, { method = 'GET', body } = {}) {
  const response = await fetch(API_URL + path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'include', // sends the session cookie
  });

  if (!response.ok) {
    const { error, message } = await readErrorBody(response);
    throw new ApiError(response.status, error ?? 'unknown_error', message ?? response.statusText);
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
