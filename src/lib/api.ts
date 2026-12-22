// Tiny fetch wrapper for the API. Throws an Error with the server's
// message so forms can show it directly.

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      typeof data?.error === 'string' ? data.error : `Request failed (${res.status})`
    );
  }
  return data as T;
}

export function apiSend<T>(path: string, method: string, body: unknown): Promise<T> {
  return api<T>(path, { method, body: JSON.stringify(body) });
}
