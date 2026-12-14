// Tiny fetch wrapper. Every backend call goes through `request`.
// The backend address comes from VITE_API_URL (see .env.example).

const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

// No backend configured → the app runs on the example data in mockApi.js.
export const USE_MOCK_DATA = API_URL === '';

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export async function request(path, { method = 'GET', body } = {}) {
  const response = await fetch(API_URL + path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'include', // sends cookies, so session-based auth on the backend just works
  });

  if (!response.ok) {
    throw new ApiError(response.status, await readErrorMessage(response));
  }
  return response.status === 204 ? null : response.json();
}

// Uses { "message": "..." } or { "error": "..." } from the backend if present, otherwise the raw text.
async function readErrorMessage(response) {
  const text = await response.text().catch(() => '');
  try {
    const json = JSON.parse(text);
    return json.message || json.error || text || response.statusText;
  } catch {
    return text || response.statusText;
  }
}
